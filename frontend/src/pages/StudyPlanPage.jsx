import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import axios from 'axios';

export default function StudyPlanPage() {
    const { workspaceId } = useParams();
    const [plan, setPlan] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);

    const today_date = new Date().toISOString().split('T')[0];
    
    useEffect(() => {
        const fetchAndGeneratePlan = async () => {
            setIsLoading(true);
            try {
                // Step 1: Try to fetch the existing plan first
                const response = await axios.get(`/api/study-plan/${workspaceId}`);
                setPlan(response.data.study_plan);
            } catch (fetchError) {
                // Step 2: If fetching fails (404), it means no plan exists. So, generate one.
                if (fetchError.response && fetchError.response.status === 404) {
                    try {
                        const genResponse = await axios.post('/api/generate_study_plan', { workspace_id: workspaceId });
                        setPlan(genResponse.data.study_plan);
                    } catch (genError) {
                        setError(genError.response?.data?.error || "Failed to generate a new study plan.");
                    }
                } else {
                    setError("An error occurred while fetching the study plan.");
                }
            } finally {
                setIsLoading(false);
            }
        };
        fetchAndGeneratePlan();
    }, [workspaceId]);

    return (
        <div className="min-h-screen bg-gray-900 text-white">
            <header className="bg-gray-800 p-4">
                <Link to={`/workspace/${workspaceId}`} className="text-blue-400 hover:underline">&larr; Back to Workspace</Link>
            </header>
            <main className="p-8 max-w-4xl mx-auto">
                <h1 className="text-4xl font-bold mb-6">Generated Study Plan</h1>
                {isLoading && <div className="text-center"><p className="text-xl">🤖 Generating your plan...</p></div>}
                {error && <div className="bg-red-500 p-4 rounded-lg text-center">{error}</div>}
                {plan && (
                    <div className="space-y-4">
                        {/* --- THIS IS THE NEW DISPLAY LOGIC --- */}
                        {plan.map((day, index) => {
                            const isToday = day.date === today_date;
                            return (
                                <details key={index} className={`bg-gray-800 p-4 rounded-lg border-l-4 ${isToday ? 'border-yellow-400' : 'border-blue-400'}`} open={isToday}>
                                    <summary className="cursor-pointer text-lg font-bold flex justify-between items-center">
                                        <div>
                                            <span className="text-gray-400">{day.date}</span> - {day.topic}
                                        </div>
                                        {isToday && <span className="text-yellow-400 text-sm font-normal bg-yellow-900/50 px-2 py-1 rounded">TODAY</span>}
                                    </summary>
                                    <ul className="list-disc list-inside space-y-2 text-gray-300 mt-4 pl-4">
                                        {day.tasks.map((task, taskIndex) => (
                                            <li key={taskIndex}>{task}</li>
                                        ))}
                                    </ul>
                                </details>
                            );
                        })}
                        {/* --- END OF NEW DISPLAY LOGIC --- */}
                    </div>
                )}
            </main>
        </div>
    );
}