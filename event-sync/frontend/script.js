const socket = io("http://localhost:3000");

// --- Central State ---
let state = {
    events: [],
    filter: "all",
    searchQuery: "",
    editId: null
};

// --- Toast System ---
function showToast(message, type = "info") {
    const toast = document.getElementById("toast");
    toast.innerText = message;
    
    // Apply dynamic colors based on type
    toast.style.background = type === "error" ? "var(--danger)" : "var(--text-bold)";
    
    toast.classList.add("show-toast");
    setTimeout(() => toast.classList.remove("show-toast"), 3000);
}

// --- Filter & Search Logic ---
function setFilter(type, event) {
    state.filter = type;
    
    // UI Update for buttons
    document.querySelectorAll(".filters button").forEach(btn => btn.classList.remove("active"));
    if (event) event.target.classList.add("active");
    
    renderEvents();
}

function handleSearch(query) {
    state.searchQuery = query.toLowerCase();
    renderEvents();
}

// --- API Calls ---
async function loadEvents() {
    try {
        const res = await fetch("http://localhost:3000/events");
        state.events = await res.json();
        renderEvents();
    } catch (err) {
        console.error(err);
        showToast("Connection lost. Check server.", "error");
    }
}

async function addEvent() {
    const inputs = {
        title: document.getElementById("title").value.trim(),
        description: document.getElementById("desc").value.trim(),
        start_time: document.getElementById("start").value,
        end_time: document.getElementById("end").value
    };

    if (!inputs.title || !inputs.description) {
        showToast("Please fill in required fields", "error");
        return;
    }

    const url = state.editId 
        ? `http://localhost:3000/event/${state.editId}` 
        : "http://localhost:3000/event";
    
    const method = state.editId ? "PUT" : "POST";

    try {
        const res = await fetch(url, {
            method: method,
            headers: { 
                "Content-Type": "application/json",
                "Authorization": localStorage.getItem("token") 
            },
            body: JSON.stringify(inputs)
        });

        if (!res.ok) throw new Error("Request failed");

        showToast(state.editId ? "Event updated successfully!" : "Event added!");
        resetForm();
        // socket will trigger the reloadEvents()
    } catch (err) {
        showToast("Error saving event", "error");
    }
}

async function deleteEvent(id) {
    if (!confirm("Are you sure?")) return;
    
    try {
        await fetch(`http://localhost:3000/event/${id}`, { 
            method: "DELETE",
            headers: { "Authorization": localStorage.getItem("token") }
        });
        showToast("Event removed");
    } catch (err) {
        showToast("Failed to delete", "error");
    }
}

// --- UI Rendering ---
function renderEvents() {
    const container = document.getElementById("events");
    container.innerHTML = "";

    const now = new Date();

    const filtered = state.events.filter(ev => {
        // Search Filter
        const matchesSearch = ev.title.toLowerCase().includes(state.searchQuery);
        if (!matchesSearch) return false;

        // Time Filter
        const evDate = new Date(ev.start_time);
        if (state.filter === "upcoming") return evDate >= now;
        if (state.filter === "past") return evDate < now;
        
        return true;
    });

    if (filtered.length === 0) {
        container.innerHTML = `<div class="card" style="text-align:center; color:var(--text-muted)">No events found.</div>`;
        return;
    }

    filtered.forEach(ev => {
        const status = getStatus(ev.start_time);
        const card = document.createElement("div");
        card.className = "event-item card";
        card.innerHTML = `
            <div class="event-content">
                <span class="status-pill status-${status.toLowerCase()}">${status}</span>
                <b>${ev.title}</b>
                <p>${ev.description}</p>
                <small class="text-muted">
                    📅 ${formatDate(ev.start_time)} — ${formatDate(ev.end_time)}
                </small>
            </div>
            <div class="event-actions">
                <button class="btn-outline" onclick="prepareEdit(${JSON.stringify(ev).replace(/"/g, '&quot;')})">Edit</button>
                <button class="btn-outline" style="color:var(--danger)" onclick="deleteEvent(${ev.id})">Delete</button>
            </div>
        `;
        container.appendChild(card);
    });
}

function prepareEdit(eventObj) {
    state.editId = eventObj.id;
    document.getElementById("title").value = eventObj.title;
    document.getElementById("desc").value = eventObj.description;
    document.getElementById("start").value = eventObj.start_time ? eventObj.start_time.slice(0, 16) : "";
    document.getElementById("end").value = eventObj.end_time ? eventObj.end_time.slice(0, 16) : "";
    
    document.getElementById("submitBtn").innerText = "Save Changes";
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetForm() {
    state.editId = null;
    document.getElementById("title").value = "";
    document.getElementById("desc").value = "";
    document.getElementById("start").value = "";
    document.getElementById("end").value = "";
    document.getElementById("submitBtn").innerText = "Add Event";
}

// --- Utilities ---
function getStatus(time) {
    if (!time) return "Upcoming";
    return new Date(time) >= new Date() ? "Upcoming" : "Past";
}

function formatDate(dt) {
    if (!dt) return "N/A";
    return new Date(dt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

// --- Real-time Listeners ---
socket.on("new_event", () => loadEvents());
socket.on("delete_event", () => loadEvents());
socket.on("update_event", () => loadEvents());

// --- Initial Init ---
loadEvents();