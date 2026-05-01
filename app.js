import { db, auth } from './firebase-config.js';
import { 
    collection, 
    addDoc, 
    getDocs, 
    updateDoc, 
    deleteDoc, 
    doc, 
    serverTimestamp, 
    query, 
    orderBy 
} from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";
import { 
    signInWithEmailAndPassword, 
    signOut, 
    onAuthStateChanged,
    updateProfile
} from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";

// State
let jobsList = [];
let editingJobId = null;
let currentUser = null;
let statusChartInstance = null;
let modelChartInstance = null;

// DOM Elements
const body = document.body;
const themeToggle = document.getElementById('theme-toggle');
const addJobBtn = document.getElementById('add-job-btn');
const modal = document.getElementById('job-modal');
const closeModalBtn = document.getElementById('close-modal-btn');
const cancelBtn = document.getElementById('cancel-btn');
const jobForm = document.getElementById('job-form');
const jobsContainer = document.getElementById('jobs-container');
const loader = document.getElementById('loader');
const emptyState = document.getElementById('empty-state');
const searchInput = document.getElementById('search-input');
const toast = document.getElementById('toast');

// Auth DOM Elements
const authOverlay = document.getElementById('auth-overlay');
const loginForm = document.getElementById('login-form');
const authError = document.getElementById('auth-error');
const userEmailDisplay = document.getElementById('user-email');
const logoutBtn = document.getElementById('logout-btn');

// SPA DOM Elements
const tableBody = document.getElementById('table-body');
const navLinks = document.querySelectorAll('.nav-link');
const viewSections = document.querySelectorAll('.view-section');
const pageTitle = document.getElementById('page-title');
const pageDesc = document.getElementById('page-desc');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    setupEventListeners();
    
    // Listen for Auth State Changes
    onAuthStateChanged(auth, (user) => {
        if (user) {
            // User is signed in
            currentUser = user;
            authOverlay.classList.add('hidden');
            
            // Update Header Profile
            const displayName = user.displayName || user.email.split('@')[0];
            const photoURL = user.photoURL || `https://ui-avatars.com/api/?name=${displayName}&background=6366f1&color=fff`;
            
            userEmailDisplay.textContent = displayName;
            document.getElementById('user-avatar').src = photoURL;
            
            // Populate Settings Form
            document.getElementById('profile-name').value = user.displayName || '';
            document.getElementById('profile-photo').value = user.photoURL || '';

            fetchJobs(); // Only fetch jobs when logged in
        } else {
            // User is signed out
            currentUser = null;
            authOverlay.classList.remove('hidden');
            userEmailDisplay.textContent = '';
            document.getElementById('user-avatar').src = 'https://ui-avatars.com/api/?name=User&background=6c5ce7&color=fff';
            jobsContainer.innerHTML = '';
            updateStats([]);
        }
    });
});

// Theme Management
function initTheme() {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'light') {
        body.classList.remove('dark-mode');
        themeToggle.checked = false;
    } else {
        body.classList.add('dark-mode');
        themeToggle.checked = true;
    }
}

themeToggle.addEventListener('change', (e) => {
    if (e.target.checked) {
        body.classList.add('dark-mode');
        localStorage.setItem('theme', 'dark');
    } else {
        body.classList.remove('dark-mode');
        localStorage.setItem('theme', 'light');
    }
});

// Event Listeners
function setupEventListeners() {
    addJobBtn.addEventListener('click', () => openModal());
    closeModalBtn.addEventListener('click', closeModal);
    cancelBtn.addEventListener('click', closeModal);
    
    // Close modal on outside click
    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
    });

    jobForm.addEventListener('submit', handleJobSubmit);
    searchInput.addEventListener('input', renderJobs);

    // Auth Listeners
    loginForm.addEventListener('submit', handleLogin);
    logoutBtn.addEventListener('click', handleLogout);

    // Settings Listeners
    document.getElementById('profile-form').addEventListener('submit', handleProfileUpdate);
    document.getElementById('delete-all-btn').addEventListener('click', handleDeleteAll);

    // Form Auto-Format Listeners
    const salaryInput = document.getElementById('salary');
    salaryInput.addEventListener('input', (e) => {
        let value = e.target.value.replace(/\D/g, '');
        if (value) {
            e.target.value = parseInt(value, 10).toLocaleString('id-ID');
        } else {
            e.target.value = '';
        }
    });

    // SPA Routing Listeners
    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const viewId = link.getAttribute('data-view');
            switchView(viewId);
        });
    });
}

// SPA Routing Logic
function switchView(viewId) {
    // Update active nav link
    navLinks.forEach(link => {
        if(link.getAttribute('data-view') === viewId) {
            link.classList.add('active');
        } else {
            link.classList.remove('active');
        }
    });

    // Update active section
    viewSections.forEach(section => {
        if(section.id === `view-${viewId}`) {
            section.classList.remove('hidden');
        } else {
            section.classList.add('hidden');
        }
    });

    // Update Header
    const titles = {
        'dashboard': { title: 'Dashboard', desc: 'Track and manage your job applications.' },
        'applications': { title: 'Applications', desc: 'Detailed view of all your submitted applications.' },
        'analytics': { title: 'Analytics', desc: 'Visualizations will be added in Phase 3.2.' },
        'settings': { title: 'Settings', desc: 'Account preferences will be added in Phase 3.3.' }
    };
    
    if(titles[viewId]) {
        pageTitle.textContent = titles[viewId].title;
        pageDesc.textContent = titles[viewId].desc;
    }
}

// Authentication Logic
async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;
    const loginBtn = document.getElementById('login-btn');
    
    loginBtn.textContent = 'Signing in...';
    loginBtn.disabled = true;
    authError.classList.add('hidden');

    try {
        await signInWithEmailAndPassword(auth, email, password);
        // onAuthStateChanged will handle the UI update
        loginForm.reset();
    } catch (error) {
        console.error("Login Error: ", error);
        authError.textContent = "Invalid email or password.";
        authError.classList.remove('hidden');
    } finally {
        loginBtn.textContent = 'Sign In';
        loginBtn.disabled = false;
    }
}

async function handleLogout() {
    try {
        await signOut(auth);
        showToast("Logged out successfully");
    } catch (error) {
        console.error("Logout Error: ", error);
        showToast("Error logging out", "error");
    }
}

async function handleProfileUpdate(e) {
    e.preventDefault();
    if(!currentUser) return;
    
    const newName = document.getElementById('profile-name').value;
    const newPhoto = document.getElementById('profile-photo').value;
    const saveBtn = document.getElementById('save-profile-btn');
    
    saveBtn.textContent = 'Saving...';
    saveBtn.disabled = true;
    
    try {
        await updateProfile(currentUser, {
            displayName: newName,
            photoURL: newPhoto
        });
        
        // Update UI
        const displayName = newName || currentUser.email.split('@')[0];
        const photoURL = newPhoto || `https://ui-avatars.com/api/?name=${displayName}&background=6366f1&color=fff`;
        
        userEmailDisplay.textContent = displayName;
        document.getElementById('user-avatar').src = photoURL;
        
        showToast("Profile updated successfully", "success");
    } catch (error) {
        console.error("Profile update error: ", error);
        showToast("Error updating profile", "error");
    } finally {
        saveBtn.textContent = 'Save Profile';
        saveBtn.disabled = false;
    }
}

async function handleDeleteAll() {
    if(!currentUser) return;
    
    if(jobsList.length === 0) {
        showToast("No applications to delete", "error");
        return;
    }
    
    const confirmation = prompt("DANGER: This will delete ALL your applications. Type 'DELETE' to confirm:");
    if(confirmation !== 'DELETE') {
        if(confirmation !== null) showToast("Deletion cancelled.", "error");
        return;
    }
    
    try {
        document.getElementById('delete-all-btn').disabled = true;
        showToast("Deleting all applications...", "success");
        
        // Delete all docs one by one
        const deletePromises = jobsList.map(job => deleteDoc(doc(db, 'jobs', job.id)));
        await Promise.all(deletePromises);
        
        showToast("All applications deleted successfully.", "success");
        await fetchJobs();
    } catch (error) {
        console.error("Error deleting all: ", error);
        showToast("Error deleting applications", "error");
    } finally {
        document.getElementById('delete-all-btn').disabled = false;
    }
}

// Modal Management
function openModal(jobData = null) {
    editingJobId = jobData ? jobData.id : null;
    document.getElementById('modal-title').textContent = jobData ? 'Edit Application' : 'Add New Job Application';
    
    if (jobData) {
        document.getElementById('company').value = jobData.company;
        document.getElementById('job-title').value = jobData.title;
        document.getElementById('work-model').value = jobData.model;
        document.getElementById('location').value = jobData.location;
        if (jobData.salary) {
            document.getElementById('salary').value = parseInt(jobData.salary, 10).toLocaleString('id-ID');
        } else {
            document.getElementById('salary').value = '';
        }
        document.getElementById('currency').value = jobData.currency || 'IDR';
        document.getElementById('status').value = jobData.status;
        document.getElementById('applied-date').value = jobData.appliedDate || '';
        document.getElementById('job-url').value = jobData.url || '';
        document.getElementById('notes').value = jobData.notes || '';
    } else {
        jobForm.reset();
        document.getElementById('applied-date').valueAsDate = new Date(); // default today
    }
    
    modal.classList.remove('hidden');
}

function closeModal() {
    modal.classList.add('hidden');
    jobForm.reset();
    editingJobId = null;
}

// Firebase CRUD Operations
async function fetchJobs() {
    if (!currentUser) return; // Guard clause

    try {
        loader.classList.remove('hidden');
        jobsContainer.innerHTML = '';
        emptyState.classList.add('hidden');

        const jobsRef = collection(db, 'jobs');
        const q = query(jobsRef, orderBy('createdAt', 'desc'));
        const snapshot = await getDocs(q);
        
        jobsList = [];
        snapshot.forEach((doc) => {
            jobsList.push({ id: doc.id, ...doc.data() });
        });
    } catch (error) {
        console.error("Error fetching jobs: ", error);
        showToast("Failed to load jobs. Check security rules.", "error");
    } finally {
        loader.classList.add('hidden');
        renderJobs();
    }
}

async function handleJobSubmit(e) {
    e.preventDefault();
    if (!currentUser) return;
    
    const jobData = {
        company: document.getElementById('company').value,
        title: document.getElementById('job-title').value,
        model: document.getElementById('work-model').value,
        location: document.getElementById('location').value,
        salary: document.getElementById('salary').value.replace(/\D/g, ''),
        currency: document.getElementById('currency').value,
        status: document.getElementById('status').value,
        appliedDate: document.getElementById('applied-date').value,
        url: document.getElementById('job-url').value,
        notes: document.getElementById('notes').value,
        updatedAt: serverTimestamp()
    };

    try {
        const jobsRef = collection(db, 'jobs');
        const saveBtn = document.getElementById('save-btn');
        saveBtn.textContent = "Saving...";
        saveBtn.disabled = true;

        if (editingJobId) {
            // Update existing
            const docRef = doc(db, 'jobs', editingJobId);
            await updateDoc(docRef, jobData);
            showToast("Job application updated successfully!", "success");
        } else {
            // Add new
            jobData.createdAt = serverTimestamp();
            await addDoc(jobsRef, jobData);
            showToast("Job application added successfully!", "success");
        }
        
        closeModal();
        await fetchJobs(); // Refresh list
    } catch (error) {
        console.error("Error saving job: ", error);
        showToast("Error saving application.", "error");
    } finally {
        const saveBtn = document.getElementById('save-btn');
        saveBtn.textContent = "Save Application";
        saveBtn.disabled = false;
    }
}

window.deleteJob = async (id) => {
    if(!confirm("Are you sure you want to delete this application?")) return;
    if(!currentUser) return;

    try {
        await deleteDoc(doc(db, 'jobs', id));
        showToast("Application deleted", "success");
        await fetchJobs();
    } catch (error) {
        console.error("Error deleting: ", error);
        showToast("Error deleting application", "error");
    }
};

window.editJob = (id) => {
    const job = jobsList.find(j => j.id === id);
    if(job) openModal(job);
};

// Rendering
function renderJobs() {
    const searchTerm = searchInput.value.toLowerCase();

    const filteredJobs = jobsList.filter(job => {
        return job.company.toLowerCase().includes(searchTerm) || 
               job.title.toLowerCase().includes(searchTerm);
    });

    updateStats(jobsList);

    if (filteredJobs.length === 0) {
        jobsContainer.innerHTML = '';
        if(tableBody) tableBody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 2rem;">No jobs found.</td></tr>';
        emptyState.classList.remove('hidden');
        return;
    }

    emptyState.classList.add('hidden');
    jobsContainer.innerHTML = filteredJobs.map(job => createJobCard(job)).join('');
    if(tableBody) tableBody.innerHTML = filteredJobs.map(job => createTableRow(job)).join('');
    
    renderAnalytics();
}

function createJobCard(job) {
    const statusClass = 'status-' + job.status.replace(/\s+/g, '-');
    const colorVar = `var(--status-${job.status.toLowerCase().replace(/\s+/g, '')})`;
    
    let displayDate = 'N/A';
    if(job.appliedDate) {
        try {
            displayDate = new Date(job.appliedDate).toLocaleDateString('en-US', {
                month: 'short', day: 'numeric', year: 'numeric'
            });
        } catch(e) {}
    }
    
    let displaySalary = '';
    if(job.salary) {
        const curr = job.currency || 'IDR';
        displaySalary = new Intl.NumberFormat('id-ID', { 
            style: 'currency', 
            currency: curr, 
            minimumFractionDigits: 0, 
            maximumFractionDigits: 0 
        }).format(job.salary);
    }

    return `
        <div class="job-card" style="--card-accent: ${colorVar}">
            <div class="card-header">
                <div class="company-info">
                    <h3>${escapeHTML(job.title)}</h3>
                    <p>${escapeHTML(job.company)}</p>
                </div>
                <span class="status-badge ${statusClass}">${escapeHTML(job.status)}</span>
            </div>
            
            <div class="card-body">
                <div class="detail-item">
                    <i class="fa-solid fa-location-dot"></i>
                    <span>${escapeHTML(job.location || 'Not specified')} (${escapeHTML(job.model)})</span>
                </div>
                ${displaySalary ? `
                <div class="detail-item">
                    <i class="fa-solid fa-money-bill-wave"></i>
                    <span>${displaySalary}</span>
                </div>` : ''}
                ${job.url ? `
                <div class="detail-item">
                    <i class="fa-solid fa-link"></i>
                    <a href="${escapeHTML(job.url)}" target="_blank" style="color: var(--accent-primary); text-decoration: none;">View Job Post</a>
                </div>` : ''}
            </div>
            
            <div class="card-footer">
                <div class="date-applied">
                    <i class="fa-regular fa-calendar"></i> Applied: ${displayDate}
                </div>
                <div class="card-actions">
                    <button onclick="editJob('${job.id}')" title="Edit"><i class="fa-solid fa-pen"></i></button>
                    <button onclick="deleteJob('${job.id}')" class="delete-btn" title="Delete"><i class="fa-solid fa-trash"></i></button>
                </div>
            </div>
        </div>
    `;
}

function createTableRow(job) {
    const statusClass = 'status-' + job.status.replace(/\s+/g, '-');
    
    let displayDate = 'N/A';
    if(job.appliedDate) {
        try {
            displayDate = new Date(job.appliedDate).toLocaleDateString('en-US', {
                month: 'short', day: 'numeric', year: 'numeric'
            });
        } catch(e) {}
    }

    let displaySalary = '-';
    if(job.salary) {
        const curr = job.currency || 'IDR';
        displaySalary = new Intl.NumberFormat('id-ID', { 
            style: 'currency', 
            currency: curr, 
            minimumFractionDigits: 0, 
            maximumFractionDigits: 0 
        }).format(job.salary);
    }

    return `
        <tr>
            <td>
                <div class="table-company-info">
                    <strong>${escapeHTML(job.title)}</strong>
                    <span>${escapeHTML(job.company)} • ${escapeHTML(job.model)}</span>
                </div>
            </td>
            <td>${displayDate}</td>
            <td><span class="status-badge ${statusClass}">${escapeHTML(job.status)}</span></td>
            <td>${displaySalary}</td>
            <td>
                <div class="table-actions">
                    <button onclick="editJob('${job.id}')" title="Edit"><i class="fa-solid fa-pen"></i></button>
                    <button onclick="deleteJob('${job.id}')" class="delete-btn" title="Delete"><i class="fa-solid fa-trash"></i></button>
                </div>
            </td>
        </tr>
    `;
}

function updateStats(jobs) {
    document.getElementById('stat-total').textContent = jobs.length;
    document.getElementById('stat-rejected').textContent = jobs.filter(j => j.status === 'Rejected').length;
}

// Utils
function showToast(message, type = 'success') {
    const toastMsg = document.getElementById('toast-message');
    toast.className = `toast ${type}`;
    toastMsg.textContent = message;
    
    setTimeout(() => {
        toast.classList.add('hidden');
    }, 3000);
}

function escapeHTML(str) {
    if(!str) return '';
    return str.replace(/[&<>'"]/g, 
        tag => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        }[tag] || tag)
    );
}

// Analytics
function renderAnalytics() {
    const statusCtx = document.getElementById('statusChart');
    const modelCtx = document.getElementById('modelChart');
    
    if (!statusCtx || !modelCtx) return;

    if (statusChartInstance) statusChartInstance.destroy();
    if (modelChartInstance) modelChartInstance.destroy();

    // Prepare Data: Status
    const statusCounts = {};
    jobsList.forEach(job => {
        statusCounts[job.status] = (statusCounts[job.status] || 0) + 1;
    });
    
    // Prepare Data: Work Model
    const modelCounts = {};
    jobsList.forEach(job => {
        const model = job.model || 'Unknown';
        modelCounts[model] = (modelCounts[model] || 0) + 1;
    });

    // Chart Options
    const textColor = getComputedStyle(document.body).getPropertyValue('--text-primary').trim() || '#fff';
    const chartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                position: 'right',
                labels: { color: textColor }
            }
        }
    };

    // Colors mapping
    const getStatusColor = (status) => {
        const defaultColor = '#94a3b8';
        const colors = {
            'Saved': '#94a3b8',
            'Applied': '#3b82f6',
            'Assessment': '#f59e0b',
            'Interview 1': '#8b5cf6',
            'Interview 2': '#d946ef',
            'Offered': '#10b981',
            'Rejected': '#ef4444'
        };
        return colors[status] || defaultColor;
    };

    const statusLabels = Object.keys(statusCounts);
    const statusData = Object.values(statusCounts);
    const statusBgColors = statusLabels.map(s => getStatusColor(s));

    statusChartInstance = new Chart(statusCtx, {
        type: 'doughnut',
        data: {
            labels: statusLabels,
            datasets: [{
                data: statusData,
                backgroundColor: statusBgColors,
                borderWidth: 0
            }]
        },
        options: chartOptions
    });

    const modelLabels = Object.keys(modelCounts);
    const modelData = Object.values(modelCounts);
    const modelBgColors = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];

    modelChartInstance = new Chart(modelCtx, {
        type: 'pie',
        data: {
            labels: modelLabels,
            datasets: [{
                data: modelData,
                backgroundColor: modelBgColors,
                borderWidth: 0
            }]
        },
        options: chartOptions
    });
}
