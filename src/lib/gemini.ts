import { GoogleGenAI, Type } from "@google/genai";
import { Bill } from "./types";

const ai = new GoogleGenAI({ apiKey: import.meta.env.VITE_GEMINI_API_KEY as string });

// Converts a File object to a GoogleGenerativeAI.Part object.
async function fileToGenerativePart(file: File) {
  const base64EncodedDataPromise = new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve((reader.result as string).split(",")[1]);
    reader.readAsDataURL(file);
  });
  return {
    inlineData: {
      data: await base64EncodedDataPromise,
      mimeType: file.type,
    },
  };
}

const receiptSchema = {
    type: Type.OBJECT,
    properties: {
        items: {
            type: Type.ARRAY,
            description: "A list of items on the receipt.",
            items: {
                type: Type.OBJECT,
                properties: {
                    name: {
                        type: Type.STRING,
                        description: "The name of the item.",
                    },
                    price: {
                        type: Type.NUMBER,
                        description: "The price of the item.",
                    },
                },
                required: ["name", "price"],
            },
        },
        tax: {
            type: Type.NUMBER,
            description: "The total tax amount.",
        },
        tip: {
            type: Type.NUMBER,
            description: "The total tip or gratuity amount. If not present, this should be 0.",
        },
        total: {
            type: Type.NUMBER,
            description: "The final total amount on the receipt.",
        },
    },
    required: ["items", "tax", "tip", "total"],
};

export async function updateBillAssignments(bill: Bill, userInput: string): Promise<Bill> {
    const assignmentSchema = {
        type: Type.OBJECT,
        properties: {
            items: {
                type: Type.ARRAY,
                description: "An array of items with updated assignments.",
                items: {
                    type: Type.OBJECT,
                    properties: {
                        id: {
                            type: Type.INTEGER,
                            description: "The unique ID of the item.",
                        },
                        assignedTo: {
                            type: Type.ARRAY,
                            description: "An array of names of people this item is assigned to.",
                            items: {
                                type: Type.STRING,
                            },
                        },
                    },
                    required: ["id", "assignedTo"],
                },
            },
        },
        required: ["items"],
    };

    const prompt = `Given the current bill, update the item assignments based on the user's request. Only return the updated items in the specified JSON format. Do not modify prices or names. Be smart about assigning items to multiple people if the user says they shared something. For example, if the user says 'Sarah and Sue shared the pizza', assign the pizza to both 'Sarah' and 'Sue'.

User Request: "${userInput}"

Current Bill:\n${JSON.stringify(bill.items, null, 2)}`;

    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
            responseMimeType: 'application/json',
            responseSchema: assignmentSchema,
        },
    });

    try {
        const jsonText = response.text.trim();
        const updatedAssignments = JSON.parse(jsonText);

        const updatedBill = { ...bill };
        updatedAssignments.items.forEach((updatedItem: { id: number; assignedTo: string[] }) => {
            const itemToUpdate = updatedBill.items.find(item => item.id === updatedItem.id);
            if (itemToUpdate) {
                itemToUpdate.assignedTo = updatedItem.assignedTo;
            }
        });

        return updatedBill;
    } catch (e) {
        console.error("Error parsing assignment JSON response:", e);
        console.error("Raw assignment response text:", response.text);
        throw new Error("The AI failed to update the bill correctly.");
    }
}

export async function parseReceipt(image: File): Promise<Bill> {
    const imagePart = await fileToGenerativePart(image);
    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: [
            {
                parts: [
                    imagePart,
                    {
                        text: 'Parse the receipt and return a JSON object with the items, tax, tip, and total. Make sure to follow the provided schema exactly.',
                    },
                ],
            },
        ],
        config: {
            responseMimeType: 'application/json',
            responseSchema: receiptSchema,
        },
    });

    try {
        const jsonText = response.text.trim();
        const data = JSON.parse(jsonText);
        // Add id and assignedTo properties to each item
        data.items = data.items.map((item: any, index: number) => ({ ...item, id: index, assignedTo: [] }));
        return data;
    } catch (e) {
        console.error("Error parsing JSON response:", e);
        console.error("Raw response text:", response.text);
        throw new Error("Failed to parse receipt. The AI response was not valid JSON.");
    }
}
