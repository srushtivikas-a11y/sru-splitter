/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { parseReceipt } from './lib/gemini';
import clsx from 'clsx';

import { Bill, PersonOwes } from './lib/types';
import Footer from './components/Footer';

export default function App() {
  const [receiptImage, setReceiptImage] = useState<string | null>(null);
  const [bill, setBill] = useState<Bill | null>(null);
  const [people, setPeople] = useState<PersonOwes>({});
  const [chatHistory, setChatHistory] = useState<{ user: string; bot: string }[]>([]);
  const [userInput, setUserInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

    const handleImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsLoading(true);
    setReceiptImage(URL.createObjectURL(file));
    setBill(null);
    setPeople({});
    setChatHistory([]);

    try {
            setError(null);
      const parsedBill = await parseReceipt(file);
      setBill(parsedBill);

    } catch (error) {
            console.error("Error parsing receipt:", error);
      setError(error instanceof Error ? error.message : 'An unknown error occurred.');
      // Handle error state in UI
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMessage = async () => {
        if (!userInput.trim() || !bill) return;

    const newUserMessage = userInput;
    setChatHistory(prev => [...prev, { user: newUserMessage, bot: '...' }]);
    setUserInput('');
    setIsLoading(true);
    setError(null);

    try {
      const updatedBill = await updateBillAssignments(bill, newUserMessage);
      setBill(updatedBill);

      // Simple bot response
      const botResponse = `I've updated the assignments. Anything else?`;
      setChatHistory(prev => {
        const newHistory = [...prev];
        newHistory[newHistory.length - 1].bot = botResponse;
        return newHistory;
      });

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
      setError(errorMessage);
      setChatHistory(prev => {
        const newHistory = [...prev];
        newHistory[newHistory.length - 1].bot = `Error: ${errorMessage}`;
        return newHistory;
      });
    } finally {
      setIsLoading(false);
    }
  
    // Recalculate totals
    if (bill) {
        const subtotal = bill.items.reduce((acc, item) => acc + item.price, 0);
        const peopleTotals: PersonOwes = {};
        const allPeople = new Set<string>();
        bill.items.forEach(item => {
            item.assignedTo.forEach(person => allPeople.add(person));
        });

        if (allPeople.size === 0) {
            setPeople({});
            return;
        }

        // Initialize totals
        allPeople.forEach(person => { peopleTotals[person] = 0; });

        // Distribute item costs
        bill.items.forEach(item => {
            if (item.assignedTo.length > 0) {
                const costPerPerson = item.price / item.assignedTo.length;
                item.assignedTo.forEach(person => {
                    peopleTotals[person] += costPerPerson;
                });
            }
        });

        // Distribute tax and tip proportionally
        allPeople.forEach(person => {
            const personSubtotal = peopleTotals[person];
            const proportion = personSubtotal / subtotal;
            peopleTotals[person] += (bill.tax * proportion) + (bill.tip * proportion);
        });

        setPeople(peopleTotals);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 text-white font-sans flex flex-col antialiased">
      {/* Left Pane: Receipt and Bill Details */}
      <div className="w-full md:w-1/2 p-8 flex flex-col bg-slate-800 shadow-2xl">
        <header className="mb-8">
          <h1 className="text-4xl font-bold text-teal-400">Splitter</h1>
          <p className="text-slate-400">Upload a receipt and let AI do the math.</p>
        </header>

        <div className="flex-grow p-6 bg-slate-900 rounded-2xl shadow-inner-lg overflow-y-auto">
          {/* Image Upload Section */}
          {!receiptImage && (
            <div className="flex flex-col items-center justify-center h-full border-4 border-dashed border-slate-700 rounded-2xl text-slate-500 hover:border-teal-500 hover:text-teal-500 transition-all duration-300">
              <label htmlFor="receipt-upload" className="cursor-pointer p-8 text-center">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-16 w-16 mx-auto mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" /></svg>
                <h2 className="text-xl font-semibold">Upload Receipt</h2>
                <p>Click here to select an image</p>
              </label>
              <input id="receipt-upload" type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
            </div>
          )}

          {/* Receipt Display Section */}
          {receiptImage && (
             <div className="animate-fade-in">
                <img src={receiptImage} alt="Receipt" className="rounded-lg shadow-lg mb-6 max-h-60 w-full object-contain" referrerPolicy="no-referrer"/>
                                {isLoading && (
                  <div className="flex items-center justify-center h-full">
                    <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-teal-500"></div>
                  </div>
                )}
                {error && (
                    <div className="text-center text-rose-400 bg-rose-900/50 p-4 rounded-lg">
                        <p className="font-semibold">Oops! Something went wrong.</p>
                        <p className="text-sm">{error}</p>
                    </div>
                )}
                {bill && (
                  <div className="space-y-3 animate-fade-in">
                    <h3 className="text-xl font-semibold text-slate-300 border-b border-slate-700 pb-2 mb-4">Receipt Details</h3>
                    {bill.items.map((item) => (
                      <div key={item.id} className="flex justify-between items-center bg-slate-800/50 p-3 rounded-lg">
                        <div>
                          <p className="font-medium text-slate-200">{item.name}</p>
                          <p className="text-xs text-slate-400">{item.assignedTo.join(', ') || 'Unassigned'}</p>
                        </div>
                        <p className="font-mono text-teal-400">${item.price.toFixed(2)}</p>
                      </div>
                    ))}
                    <div className="border-t-2 border-slate-700 my-4 pt-4 space-y-2 text-sm">
                        <div className="flex justify-between"><span className="text-slate-400">Subtotal</span> <span>${bill.items.reduce((acc, item) => acc + item.price, 0).toFixed(2)}</span></div>
                        <div className="flex justify-between"><span className="text-slate-400">Tax</span> <span>${bill.tax.toFixed(2)}</span></div>
                        <div className="flex justify-between"><span className="text-slate-400">Tip</span> <span>${bill.tip.toFixed(2)}</span></div>
                        <div className="flex justify-between font-bold text-lg mt-2 pt-2 border-t border-slate-700"><span className="text-slate-200">Total</span> <span className="text-teal-300">${bill.total.toFixed(2)}</span></div>
                    </div>
                  </div>
                )}
             </div>
          )}
        </div>

        {/* Totals Section */}
        <div className="mt-8">
            <h2 className="text-2xl font-semibold text-slate-300 mb-4">Summary</h2>
            <div className="p-6 bg-slate-900 rounded-2xl shadow-inner-lg">
                                {/* Summary of what each person owes will go here */}
                {Object.keys(people).length > 0 ? (
                    <div className="space-y-3 animate-fade-in">
                        {Object.entries(people).map(([name, amount]) => (
                            <div key={name} className="flex justify-between items-center bg-slate-800/50 p-3 rounded-lg">
                                <p className="font-medium text-slate-200">{name}</p>
                                <p className="font-mono text-teal-400">${amount.toFixed(2)}</p>
                            </div>
                        ))}
                    </div>
                ) : (
                                    <p className="text-slate-500">Assign items in the chat to see the breakdown.</p>
                )}
            </div>
        </div>
      </div>

      <main className="flex flex-col md:flex-row flex-grow"> {/* Right Pane: Chat Interface */}
      <div className="w-full md:w-1/2 p-8 flex flex-col">
        <div className="flex-grow flex flex-col bg-slate-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="p-6 flex-grow overflow-y-auto">
                                                {/* Chat messages will be rendered here */}
                {chatHistory.map((entry, index) => (
                    <div key={index} className="mb-6 animate-fade-in">
                        <p className="text-right text-teal-300 mb-1">You</p>
                        <div className="bg-teal-500/20 p-3 rounded-lg rounded-br-none ml-auto max-w-lg">
                            <p>{entry.user}</p>
                        </div>
                        <p className="text-left text-slate-400 mt-3 mb-1">Splitter AI</p>
                        <div className={clsx(
                            "p-3 rounded-lg rounded-bl-none mr-auto max-w-lg",
                            entry.bot.startsWith('Error:') ? 'bg-rose-500/20' : 'bg-slate-700/50'
                        )}>
                            <p className="whitespace-pre-wrap">{entry.bot}</p>
                        </div>
                    </div>
                ))}
                <div className="text-center text-slate-500 p-8">Welcome! Once you've uploaded a receipt, tell me who had what.</div>
            </div>
            <div className="p-4 bg-slate-900/50 border-t border-slate-700">
                <div className="flex items-center bg-slate-700 rounded-full p-2">
                    <input 
                        type="text" 
                        value={userInput}
                        onChange={(e) => setUserInput(e.target.value)}
                        onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                        placeholder="e.g., 'Dhruv had the nachos'"
                        className="flex-grow bg-transparent text-white placeholder-slate-500 focus:outline-none px-4"
                        disabled={!bill || isLoading}
                    />
                    <button 
                        onClick={handleSendMessage}
                        disabled={!bill || isLoading}
                        className="bg-teal-500 text-white rounded-full p-3 hover:bg-teal-400 disabled:bg-slate-600 disabled:cursor-not-allowed transition-all duration-300 transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-slate-800 focus:ring-teal-500"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                    </button>
                </div>
            </div>
        </div>
      </div>
</main>
<Footer />
</div>
  );
}
