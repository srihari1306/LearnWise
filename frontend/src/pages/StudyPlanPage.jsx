import React, { useState, useEffect } from 'react';
import { useParams, Link, useLocation } from 'react-router-dom';
import axios from 'axios';

export default function StudyPlanPage() {
    const { pdfId } = useParams();
    const location = useLocation();
    const [plan, setPlan] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const deadline = location.state?.deadline;
        if (!deadline) {
            setError("No deadline was provided. Please go back and generate the plan again.");
            setIsLoading(false);
            return;
        }
        const generatePlan = async () => {
            try {
                // Send the deadline in the POST request body
                const response = await axios.post('/api/generate_study_plan', {
                    pdf_file_id: pdfId,
                    deadline: deadline
                });
                setPlan(response.data.study_plan);
            } catch (err) {
                setError("Failed to generate a study plan. Please ensure the document is a syllabus and try again.");
                console.error(err);
            } finally {
                setIsLoading(false);
            }
        };
        generatePlan();
    }, [pdfId, location.state]);

    return (
        <div className="min-h-screen bg-gray-900 text-white">
            <header className="bg-gray-800 p-4">
                <Link to="/dashboard" className="text-blue-400 hover:underline">&larr; Back to Dashboard</Link>
            </header>
            <main className="p-8 max-w-4xl mx-auto">
                <h1 className="text-4xl font-bold mb-6">Generated Study Plan</h1>
                {isLoading && (
                    <div className="text-center">
                        <p className="text-xl">🤖 Generating your personalized study plan... this may take a moment.</p>
                    </div>
                )}
                {error && <div className="bg-red-500 p-4 rounded-lg text-center">{error}</div>}
                {plan && (
                    <div className="space-y-6">
                        {plan.map((week, index) => (
                            <div key={index} className="bg-gray-800 p-6 rounded-lg">
                                <h2 className="text-2xl font-bold text-blue-400 mb-3">{week.week}: {week.topic}</h2>
                                <ul className="list-disc list-inside space-y-2 text-gray-300">
                                    {week.tasks.map((task, taskIndex) => (
                                        <li key={taskIndex}>{task}</li>
                                    ))}
                                </ul>
                            </div>
                        ))}
                    </div>
                )}
            </main>
        </div>
    );
}