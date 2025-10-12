import React, { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts';

export default function WorkspaceAnalytics() {
    const { workspaceId } = useParams();
    const [analytics, setAnalytics] = useState(null);
    const [plan, setPlan] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    
    const [completedTasks, setCompletedTasks] = useState(() => {
        const saved = localStorage.getItem(`completedTasks_${workspaceId}`);
        return saved ? JSON.parse(saved) : {};
    });

    const todayRef = useRef(null);

    useEffect(() => {
        const fetchAllData = async () => {
            setIsLoading(true);
            try {
                const [analyticsRes, planRes] = await Promise.all([
                    axios.get(`/api/workspace/${workspaceId}/analytics`),
                    axios.get(`/api/study-plan/${workspaceId}`)
                ]);
                setAnalytics(analyticsRes.data);
                setPlan(planRes.data.study_plan);
            } catch (error) {
                if (error.response && error.response.status === 404) {
                   setPlan([]);
                   // If analytics also fails, we can handle that here
                   if(!analytics) {
                       const analyticsRes = await axios.get(`/api/workspace/${workspaceId}/analytics`);
                       setAnalytics(analyticsRes.data);
                   }
                } else {
                   console.error("Failed to fetch data:", error);
                }
            } finally {
                setIsLoading(false);
            }
        };
        fetchAllData();
    }, [workspaceId]);

    useEffect(() => {
        localStorage.setItem(`completedTasks_${workspaceId}`, JSON.stringify(completedTasks));
    }, [completedTasks, workspaceId]);
    
    useEffect(() => {
        if (!isLoading && plan && todayRef.current) {
            todayRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }, [isLoading, plan]);

    const handleTaskToggle = (taskText) => {
        setCompletedTasks(prev => ({ ...prev, [taskText]: !prev[taskText] }));
    };

    if (isLoading) return <p className="p-8">Loading your daily dashboard...</p>;

    const { total_questions, learned_questions, mastered_questions } = analytics || {total_questions: 0, learned_questions: 0, mastered_questions: 0};
    const not_yet_learned = total_questions - learned_questions;
    const learning = learned_questions - mastered_questions;

    const pieData = [
        { name: 'Not Yet Learned', value: not_yet_learned > 0 ? not_yet_learned : 0 },
        { name: 'Currently Learning', value: learning > 0 ? learning : 0 },
        { name: 'Mastered', value: mastered_questions > 0 ? mastered_questions : 0 },
    ].filter(item => item.value > 0);
    
    const COLORS = ['#4b5563', '#facc15', '#4ade80'];
    const today_date = new Date().toISOString().split('T')[0];

    return (
        <div className="p-8 text-white overflow-y-auto h-full">
            <h2 className="text-3xl font-bold mb-6 text-center">Daily Dashboard & Progress</h2>
            
            {analytics && (
                 <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8 text-center">
                    <div className="bg-gray-700 p-4 rounded-lg"><p className="text-4xl font-bold">{total_questions}</p><p>Total Concepts</p></div>
                    <div className="bg-gray-700 p-4 rounded-lg"><p className="text-4xl font-bold text-yellow-400">{learning}</p><p>Concepts in Review</p></div>
                    <div className="bg-gray-700 p-4 rounded-lg"><p className="text-4xl font-bold text-green-400">{mastered_questions}</p><p>Concepts Mastered</p></div>
                </div>
            )}
            
            <hr className="border-gray-700 my-8" />

            <h2 className="text-3xl font-bold mb-6 text-center">Your Study Plan Checklist</h2>
            {plan && plan.length > 0 ? (
                <div className="space-y-4">
                    {plan.map((day, index) => {
                        const isToday = day.date === today_date;
                        const totalTasks = day.tasks.length;
                        const completedCount = day.tasks.filter(task => completedTasks[task]).length;
                        const progressPercentage = totalTasks > 0 ? (completedCount / totalTasks) * 100 : 0;

                        return (
                            <div key={index} ref={isToday ? todayRef : null} className={`bg-gray-800 p-4 rounded-lg border-l-4 ${isToday ? 'border-yellow-400' : 'border-blue-400'}`}>
                                <h3 className="text-xl font-bold flex justify-between items-center">
                                    <span>{day.date} - {day.topic}</span>
                                    {isToday && <span className="text-yellow-400 text-sm font-normal bg-yellow-900/50 px-2 py-1 rounded">TODAY</span>}
                                </h3>
                                <div className="w-full bg-gray-600 rounded-full h-2.5 my-3">
                                    <div className="bg-green-500 h-2.5 rounded-full" style={{ width: `${progressPercentage}%` }}></div>
                                </div>
                                <ul className="space-y-2 text-gray-300 mt-4 pl-2">
                                    {day.tasks.map((task, taskIndex) => (
                                        <li key={taskIndex} className="flex items-center">
                                            <input type="checkbox" id={`task-${index}-${taskIndex}`} checked={!!completedTasks[task]} onChange={() => handleTaskToggle(task)}
                                                className="w-4 h-4 text-blue-600 bg-gray-700 border-gray-600 rounded focus:ring-blue-500"/>
                                            <label htmlFor={`task-${index}-${taskIndex}`} className={`ml-2 ${completedTasks[task] ? 'line-through text-gray-500' : ''}`}>{task}</label>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div className="text-center text-gray-400 bg-gray-800 p-6 rounded-lg">
                    <p>No study plan has been generated for this workspace yet.</p>
                    <p className="text-sm mt-2">Generate one by clicking "Generate Study Plan" in the header of the "Chat" tab.</p>
                </div>
            )}
        </div>
    );
}