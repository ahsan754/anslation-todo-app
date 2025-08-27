import React, { useState, useEffect, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, addDoc, onSnapshot, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth';

// --- Firebase Configuration ---
// This configuration is specific to your Firebase project.
const firebaseConfig = {
  apiKey: "AIzaSyBAYAwbXOjCShlnL0ytfPVvZHULBjjY92s",
  authDomain: "anslation-todo-project.firebaseapp.com",
  projectId: "anslation-todo-project",
  storageBucket: "anslation-todo-project.appspot.com",
  messagingSenderId: "471072112469",
  appId: "1:471072112469:web:888f1718365abef311b9dc"
};


// --- SVG Icons ---
// Using inline SVGs for icons to keep the component self-contained.
const CheckIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-check"><path d="M20 6 9 17l-5-5"/></svg>
);

const EditIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-pencil"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>
);

const TrashIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-trash-2"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>
);

const SaveIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-save"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
);

const LoaderIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-loader-circle animate-spin">
        <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
    </svg>
);


// --- Main App Component ---
export default function App() {
    // --- State Management ---
    const [tasks, setTasks] = useState([]);
    const [newTask, setNewTask] = useState('');
    const [editingTask, setEditingTask] = useState(null); // Holds the task object being edited
    const [editingText, setEditingText] = useState(''); // Holds the text for the task being edited
    const [filter, setFilter] = useState('all'); // 'all', 'active', 'completed'
    const [isLoading, setIsLoading] = useState(true); // Loading state for initial data fetch
    const [error, setError] = useState(null); // Error state for Firebase operations

    // --- Firebase State ---
    // These refs will hold the Firebase instances. Using refs avoids re-initialization on re-renders.
    const db = useRef(null);
    const auth = useRef(null);
    const userId = useRef(null);
    const tasksCollectionRef = useRef(null);

    // --- Firebase Initialization and Auth ---
    // This effect runs only once on component mount to set up Firebase.
    useEffect(() => {
        try {
            // Initialize Firebase App and Firestore
            const app = initializeApp(firebaseConfig);
            db.current = getFirestore(app);
            auth.current = getAuth(app);
            
            // Listen for authentication state changes
            onAuthStateChanged(auth.current, async (user) => {
                if (user) {
                    // User is signed in.
                    userId.current = user.uid;
                    // Define the collection path using the user's unique ID for data privacy.
                    tasksCollectionRef.current = collection(db.current, `users/${userId.current}/tasks`);
                    
                    // Set up the real-time listener for tasks
                    setupSnapshotListener();
                } else {
                    // User is signed out. Sign in anonymously.
                    await signInAnonymously(auth.current);
                }
            });

        } catch (e) {
            console.error("Firebase initialization failed:", e);
            setError(e.message); // Display the specific error message
            setIsLoading(false);
        }
    }, []); // Empty dependency array ensures this runs only once.

    // --- Real-time Data Fetching with Firestore ---
    const setupSnapshotListener = () => {
        if (!tasksCollectionRef.current) return;

        // onSnapshot listens for real-time updates to the collection.
        const unsubscribe = onSnapshot(tasksCollectionRef.current, (snapshot) => {
            const tasksData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            // Sort tasks by creation date to show newest first.
            tasksData.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
            setTasks(tasksData);
            setIsLoading(false);
            setError(null); // Clear previous errors on successful fetch
        }, (err) => {
            console.error("Error fetching tasks:", err);
            setError("Failed to fetch tasks. Please refresh the page.");
            setIsLoading(false);
        });

        // Return the unsubscribe function to clean up the listener on component unmount.
        return () => unsubscribe();
    };


    // --- CRUD Operations ---

    /**
     * Adds a new task to Firestore.
     */
    const handleAddTask = async (e) => {
        e.preventDefault();
        if (newTask.trim() === '' || !tasksCollectionRef.current) return;

        const task = {
            text: newTask.trim(),
            completed: false,
            createdAt: new Date(),
        };

        try {
            await addDoc(tasksCollectionRef.current, task);
            setNewTask(''); // Clear input field
        } catch (err) {
            console.error("Error adding task:", err);
            setError("Failed to add task.");
        }
    };

    /**
     * Toggles the 'completed' status of a task.
     * @param {object} task - The task to update.
     */
    const handleToggleComplete = async (task) => {
        if (!db.current) return;
        const taskRef = doc(db.current, tasksCollectionRef.current.path, task.id);
        try {
            await updateDoc(taskRef, { completed: !task.completed });
        } catch (err) {
            console.error("Error updating task:", err);
            setError("Failed to update task status.");
        }
    };
    
    /**
     * Deletes a task from Firestore.
     * @param {string} id - The ID of the task to delete.
     */
    const handleDeleteTask = async (id) => {
        if (!db.current) return;
        const taskRef = doc(db.current, tasksCollectionRef.current.path, id);
        try {
            await deleteDoc(taskRef);
        } catch (err) {
            console.error("Error deleting task:", err);
            setError("Failed to delete task.");
        }
    };

    /**
     * Initiates the editing mode for a specific task.
     * @param {object} task - The task to be edited.
     */
    const handleEditTask = (task) => {
        setEditingTask(task);
        setEditingText(task.text);
    };

    /**
     * Saves the updated text for a task.
     * @param {string} id - The ID of the task to save.
     */
    const handleSaveEdit = async (id) => {
        if (editingText.trim() === '' || !db.current) return;
        const taskRef = doc(db.current, tasksCollectionRef.current.path, id);
        try {
            await updateDoc(taskRef, { text: editingText.trim() });
            setEditingTask(null); // Exit editing mode
            setEditingText('');
        } catch (err) {
            console.error("Error saving task:", err);
            setError("Failed to save task.");
        }
    };

    // --- Filtering Logic ---
    const filteredTasks = tasks.filter(task => {
        if (filter === 'active') return !task.completed;
        if (filter === 'completed') return task.completed;
        return true; // 'all'
    });

    // --- UI Rendering ---
    return (
        <div className="min-h-screen bg-gray-100 dark:bg-gray-900 text-gray-800 dark:text-gray-200 font-sans flex items-center justify-center p-4 transition-colors duration-500">
            <div className="w-full max-w-2xl mx-auto">
                <header className="text-center mb-8">
                    <h1 className="text-5xl font-extrabold text-gray-900 dark:text-white tracking-tight">
                        Todo<span className="text-blue-600 dark:text-blue-500">List</span>
                    </h1>
                    <p className="text-lg text-gray-500 dark:text-gray-400 mt-2">A simple and elegant task manager.</p>
                </header>

                <main className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl p-6 md:p-8">
                    {/* --- Add Task Form --- */}
                    <form onSubmit={handleAddTask} className="flex items-center gap-3 mb-6">
                        <input
                            type="text"
                            value={newTask}
                            onChange={(e) => setNewTask(e.target.value)}
                            placeholder="What needs to be done?"
                            className="flex-grow p-3 bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all"
                        />
                        <button
                            type="submit"
                            className="bg-blue-600 text-white font-semibold px-6 py-3 rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 dark:focus:ring-offset-gray-800 transition-transform transform hover:scale-105 disabled:bg-gray-400 disabled:cursor-not-allowed"
                            disabled={!newTask.trim()}
                        >
                            Add
                        </button>
                    </form>

                    {/* --- Filter Buttons --- */}
                    <div className="flex justify-center items-center gap-2 border-b border-gray-200 dark:border-gray-700 pb-4 mb-4">
                        {['all', 'active', 'completed'].map(f => (
                            <button
                                key={f}
                                onClick={() => setFilter(f)}
                                className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                                    filter === f
                                        ? 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-200'
                                        : 'text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700'
                                }`}
                            >
                                {f.charAt(0).toUpperCase() + f.slice(1)}
                            </button>
                        ))}
                    </div>

                    {/* --- Task List --- */}
                    <div className="space-y-3">
                        {isLoading ? (
                            <div className="flex flex-col items-center justify-center p-8 text-gray-500 dark:text-gray-400">
                                <LoaderIcon />
                                <p className="mt-2">Loading tasks...</p>
                            </div>
                        ) : error ? (
                            <div className="text-center p-4 bg-red-100 text-red-700 rounded-lg">{error}</div>
                        ) : filteredTasks.length > 0 ? (
                            filteredTasks.map(task => (
                                <div
                                    key={task.id}
                                    className="flex items-center p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg transition-all duration-300 hover:shadow-md hover:bg-gray-100 dark:hover:bg-gray-700"
                                >
                                    {editingTask?.id === task.id ? (
                                        // --- Editing View ---
                                        <>
                                            <input
                                                type="text"
                                                value={editingText}
                                                onChange={(e) => setEditingText(e.target.value)}
                                                onKeyDown={(e) => e.key === 'Enter' && handleSaveEdit(task.id)}
                                                className="flex-grow p-2 bg-white dark:bg-gray-600 border border-blue-500 rounded-md focus:outline-none"
                                                autoFocus
                                            />
                                            <button onClick={() => handleSaveEdit(task.id)} className="ml-2 p-2 text-green-600 hover:text-green-800 dark:text-green-400 dark:hover:text-green-300 transition-colors">
                                                <SaveIcon />
                                            </button>
                                        </>
                                    ) : (
                                        // --- Default View ---
                                        <>
                                            <button
                                                onClick={() => handleToggleComplete(task)}
                                                className={`mr-4 p-1 rounded-full border-2 transition-colors ${
                                                    task.completed
                                                        ? 'bg-blue-600 border-blue-600 text-white'
                                                        : 'border-gray-300 dark:border-gray-500 text-transparent'
                                                }`}
                                            >
                                                <CheckIcon />
                                            </button>
                                            <span className={`flex-grow ${task.completed ? 'line-through text-gray-400 dark:text-gray-500' : ''}`}>
                                                {task.text}
                                            </span>
                                            <div className="flex items-center gap-2">
                                                <button onClick={() => handleEditTask(task)} className="p-2 text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                                                    <EditIcon />
                                                </button>
                                                <button onClick={() => handleDeleteTask(task.id)} className="p-2 text-gray-400 hover:text-red-600 dark:hover:text-red-400 transition-colors">
                                                    <TrashIcon />
                                                </button>
                                            </div>
                                        </>
                                    )}
                                </div>
                            ))
                        ) : (
                            <div className="text-center p-8 text-gray-500 dark:text-gray-400">
                                <p>No tasks here. Add one to get started!</p>
                            </div>
                        )}
                    </div>
                </main>
                
                <footer className="text-center mt-8 text-sm text-gray-400 dark:text-gray-500">
                    <p>Built for the Anslation Internship Application.</p>
                    <p>Powered by React & Firebase.</p>
                </footer>
            </div>
        </div>
    );
}
