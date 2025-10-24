// Menghubungkan elemen DOM ke variabel
const DOM = {
    numTellers: document.getElementById('numTellers'),
    avgArrival: document.getElementById('avgArrival'),
    avgService: document.getElementById('avgService'),
    simDuration: document.getElementById('simDuration'),
    startSimButton: document.getElementById('startSimButton'),
    simTimeClock: document.getElementById('simTimeClock'),
    tellersContainer: document.getElementById('tellersContainer'),
    queueContainer: document.getElementById('queueContainer'),
    statTotalServed: document.getElementById('statTotalServed'),
    statAvgWait: document.getElementById('statAvgWait'),
    statMaxQueue: document.getElementById('statMaxQueue'),
    statTellerUtil: document.getElementById('statTellerUtil'),
    // Elemen DOM untuk Log
    logSearchInput: document.getElementById('logSearchInput'),
    activityLogContainer: document.getElementById('activityLogContainer'),
    paginationContainer: document.getElementById('paginationContainer'),
};

// Definisikan Jenis Transaksi dan rata-rata waktu (dalam menit)
const ACTIVITY_TYPES = [
    { id: 'transfer', name: 'Transfer', avgTime: 5.0 },
    { id: 'cek_saldo', name: 'Cek Saldo', avgTime: 2.0 },
    { id: 'buku_tabungan', name: 'Buat Buku', avgTime: 8.0 },
    { id: 'setor_tunai', name: 'Setor Tunai', avgTime: 4.0 },
    { id: 'penarikan', name: 'Tarik Tunai', avgTime: 3.0 }
];

// Variabel state untuk simulasi
let simulationRunning = false;
let currentTime = 0;
let eventQueue = []; // Antrian prioritas untuk kejadian
let tellers = [];
let customerQueue = []; // Antrian FIFO untuk nasabah
let stats = {};
let customerIdCounter = 0;

// State untuk Log dan Pagination
let fullActivityLog = []; // Menyimpan semua log
let currentPage = 1;
const itemsPerPage = 10; // 10 data per halaman
let currentSearchTerm = '';

// 'class Nasabah'
class Customer {
    constructor(arrivalTime) {
        this.id = ++customerIdCounter;
        this.arrivalTime = arrivalTime;
        this.serviceTime = 0;
        this.serviceStartTime = 0;
        this.transactionType = ACTIVITY_TYPES[Math.floor(Math.random() * ACTIVITY_TYPES.length)];
    }
}

// 'class Teller'
class Teller {
    constructor(id) {
        this.id = id;
        this.isIdle = true;
        this.currentCustomer = null;
        this.totalBusyTime = 0;
        this.serviceCompletionTime = 0;
    }
}

// --- Logika Inti Simulasi ---

// Fungsi utilitas untuk waktu acak (Probabilistik)
function generateExponentialTime(average) {
    return -average * Math.log(Math.random());
}

// Menambahkan kejadian ke antrian dan menjaganya terurut berdasarkan waktu
function scheduleEvent(time, type, data = {}) {
    const event = { time, type, data };
    let i = 0;
    while (i < eventQueue.length && eventQueue[i].time < time) {
        i++;
    }
    eventQueue.splice(i, 0, event);
}

// Fungsi untuk memulai simulasi
function startSimulation() {
    if (simulationRunning) return;
    simulationRunning = true;
    
    resetSimulation(); // Reset dulu
    addLogMessage("Simulasi Dimulai..."); // Baru tambahkan log pertama

    const numTellers = parseInt(DOM.numTellers.value);
    const avgArrival = parseFloat(DOM.avgArrival.value);
    const simDuration = parseInt(DOM.simDuration.value);

    for (let i = 1; i <= numTellers; i++) {
        tellers.push(new Teller(i));
    }

    scheduleEvent(generateExponentialTime(avgArrival), 'CUSTOMER_ARRIVAL');
    updateUI();
    runSimulationLoop(simDuration, avgArrival);
}

// Loop utama simulasi
function runSimulationLoop(simDuration, avgArrival) {
    if (!simulationRunning || eventQueue.length === 0) {
        simulationRunning = false;
        if (currentTime <= simDuration) { // Hanya log jika selesai normal
            addLogMessage("Simulasi Selesai.");
        }
        calculateFinalStats(simDuration);
        return;
    }

    const event = eventQueue.shift();
    currentTime = event.time;

    if (currentTime > simDuration) {
        simulationRunning = false;
        addLogMessage(`Simulasi Selesai (Durasi Tercapai: ${simDuration} menit).`);
        calculateFinalStats(simDuration);
        return;
    }

    if (event.type === 'CUSTOMER_ARRIVAL') {
        handleArrivalEvent(avgArrival);
    } else if (event.type === 'SERVICE_COMPLETION') {
        handleCompletionEvent(event.data.teller);
    }
    
    updateUI();
    setTimeout(() => runSimulationLoop(simDuration, avgArrival), 0);
}

// --- Penangan Kejadian ---

function handleArrivalEvent(avgArrival) {
    const customer = new Customer(currentTime);
    stats.totalCustomers++;

    const nextArrivalTime = currentTime + generateExponentialTime(avgArrival);
    scheduleEvent(nextArrivalTime, 'CUSTOMER_ARRIVAL');

    const idleTeller = tellers.find(t => t.isIdle);

    if (idleTeller) {
        startService(idleTeller, customer);
    } else {
        addLogMessage(`Nasabah #${customer.id} (${customer.transactionType.name}) masuk antrian.`);
        customerQueue.push(customer);
        if (customerQueue.length > stats.maxQueueLength) {
            stats.maxQueueLength = customerQueue.length;
        }
    }
}

function handleCompletionEvent(teller) {
    const finishedCustomer = teller.currentCustomer;
    addLogMessage(`Teller ${teller.id} selesai melayani Nasabah #${finishedCustomer.id}.`);
    
    stats.totalServed++;
    stats.totalWaitTime += (finishedCustomer.serviceStartTime - finishedCustomer.arrivalTime);
    stats.totalServiceTime += (currentTime - finishedCustomer.serviceStartTime);
    teller.totalBusyTime += (currentTime - finishedCustomer.serviceStartTime);
    
    if (customerQueue.length > 0) {
        const nextCustomer = customerQueue.shift();
        startService(teller, nextCustomer);
    } else {
        teller.isIdle = true;
        teller.currentCustomer = null;
    }
}

function startService(teller, customer) {
    teller.isIdle = false;
    teller.currentCustomer = customer;
    customer.serviceStartTime = currentTime;
    
    const transactionAvgTime = customer.transactionType.avgTime;
    customer.serviceTime = generateExponentialTime(transactionAvgTime);
    const completionTime = currentTime + customer.serviceTime;
    
    scheduleEvent(completionTime, 'SERVICE_COMPLETION', { teller: teller });
    
    addLogMessage(`Teller ${teller.id} mulai melayani Nasabah #${customer.id} (${customer.transactionType.name}).`);
}

// --- Logika Log, Pagination, dan Render ---

// Helper untuk format waktu
function formatSimTime(timeInMinutes) {
    const hours = Math.floor(timeInMinutes / 60);
    const minutes = Math.floor(timeInMinutes % 60);
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

// Fungsi untuk menambah log dan memicu render
function addLogMessage(message) {
    const logEntry = {
        time: currentTime,
        message: message
    };
    // Tambahkan ke *awal* array agar log terbaru di atas
    fullActivityLog.unshift(logEntry);
    
    // Render ulang log setiap ada pesan baru
    renderActivityLog();
}

// --- FUNGSI PAGINATION (VERSI BARU/SMART) ---

// Helper: Membuat tombol halaman
function createPageButton(pageNumber) {
    const button = document.createElement('button');
    button.classList.add('page-btn');
    button.innerText = pageNumber;
    if (pageNumber === currentPage) {
        button.classList.add('active');
    }
    button.addEventListener('click', () => {
        currentPage = pageNumber;
        renderActivityLog();
    });
    return button;
}

// Helper: Membuat elemen "..."
function createEllipsisElement() {
    const ellipsis = document.createElement('span');
    ellipsis.classList.add('pagination-ellipsis');
    ellipsis.innerText = '...';
    return ellipsis;
}

// Fungsi renderPagination "Pintar"
function renderPagination(totalItems) {
    DOM.paginationContainer.innerHTML = ''; // Kosongkan
    const totalPages = Math.ceil(totalItems / itemsPerPage);

    if (totalPages <= 1) return; // Tidak perlu pagination

    // Tombol "Previous" (Pojok Kiri)
    const prevButton = document.createElement('button');
    prevButton.classList.add('page-btn');
    prevButton.innerText = 'Prev';
    prevButton.disabled = (currentPage === 1);
    prevButton.addEventListener('click', () => {
        if (currentPage > 1) {
            currentPage--;
            renderActivityLog();
        }
    });
    DOM.paginationContainer.appendChild(prevButton);

    // --- Logika Inti Pagination ---
    const siblingCount = 1; // Jumlah halaman di kiri/kanan halaman aktif
    const totalSlots = siblingCount + 5; // sibling + first + last + 2 ellipsis + current

    // KASUS 1: Jika total halaman lebih sedikit dari slot, tampilkan semua
    if (totalPages <= totalSlots) {
        for (let i = 1; i <= totalPages; i++) {
            DOM.paginationContainer.appendChild(createPageButton(i));
        }
    } 
    // KASUS 2: Total halaman banyak (perlu "...")
    else {
        const leftSiblingIndex = Math.max(currentPage - siblingCount, 1);
        const rightSiblingIndex = Math.min(currentPage + siblingCount, totalPages);

        const shouldShowLeftEllipsis = leftSiblingIndex > 2;
        const shouldShowRightEllipsis = rightSiblingIndex < totalPages - 2;

        // Selalu tampilkan halaman 1
        DOM.paginationContainer.appendChild(createPageButton(1));

        // Tampilkan "..." kiri
        if (shouldShowLeftEllipsis) {
            DOM.paginationContainer.appendChild(createEllipsisElement());
        }

        // Tampilkan halaman "tengah" (di sekitar halaman aktif)
        for (let i = (shouldShowLeftEllipsis ? leftSiblingIndex : 2); 
             i <= (shouldShowRightEllipsis ? rightSiblingIndex : totalPages - 1); 
             i++) {
            DOM.paginationContainer.appendChild(createPageButton(i));
        }

        // Tampilkan "..." kanan
        if (shouldShowRightEllipsis) {
            DOM.paginationContainer.appendChild(createEllipsisElement());
        }

        // Selalu tampilkan halaman terakhir
        DOM.paginationContainer.appendChild(createPageButton(totalPages));
    }
    
    // Tombol "Next" (Pojok Kanan)
    const nextButton = document.createElement('button');
    nextButton.classList.add('page-btn');
    nextButton.innerText = 'Next';
    nextButton.disabled = (currentPage === totalPages);
    nextButton.addEventListener('click', () => {
        if (currentPage < totalPages) {
            currentPage++;
            renderActivityLog();
        }
    });
    DOM.paginationContainer.appendChild(nextButton);
}
// --- AKHIR FUNGSI PAGINATION ---


// Fungsi untuk render log (Filter + Paginate + Render)
function renderActivityLog() {
    // 1. Filter berdasarkan pencarian
    let filteredLog = fullActivityLog;
    if (currentSearchTerm) {
        filteredLog = fullActivityLog.filter(entry => 
            entry.message.toLowerCase().includes(currentSearchTerm.toLowerCase())
        );
    }

    // 2. Paginate (ambil data untuk halaman saat ini)
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    const paginatedLog = filteredLog.slice(startIndex, endIndex);

    // 3. Render ke DOM
    DOM.activityLogContainer.innerHTML = ''; // Kosongkan kontainer
    if (paginatedLog.length === 0) {
        DOM.activityLogContainer.innerHTML = `<div class="log-item">${currentSearchTerm ? 'Tidak ada hasil.' : 'Belum ada aktivitas.'}</div>`;
    } else {
        paginatedLog.forEach(entry => {
            const logItem = document.createElement('div');
            logItem.classList.add('log-item');
            const timeStr = formatSimTime(entry.time);
            logItem.innerHTML = `<strong>[${timeStr}]</strong> ${entry.message}`;
            DOM.activityLogContainer.appendChild(logItem);
        });
    }

    // 4. Render ulang tombol pagination
    renderPagination(filteredLog.length);
}

// --- Fungsi UI dan Statistik ---

// Fungsi untuk mereset simulasi ke kondisi awal
function resetSimulation() {
    currentTime = 0;
    eventQueue = [];
    tellers = [];
    customerQueue = [];
    customerIdCounter = 0;
    stats = {
        totalCustomers: 0,
        totalServed: 0,
        totalWaitTime: 0,
        totalServiceTime: 0,
        maxQueueLength: 0,
    };
    
    // Reset Log dan UI Log
    fullActivityLog = [];
    currentPage = 1;
    currentSearchTerm = '';
    DOM.logSearchInput.value = '';
    renderActivityLog(); // Render log kosong

    // Reset Tampilan DOM
    DOM.tellersContainer.innerHTML = '';
    DOM.queueContainer.innerHTML = '';
    DOM.simTimeClock.textContent = '00:00';
    DOM.statTotalServed.textContent = '0';
    DOM.statAvgWait.textContent = '0.00 menit';
    DOM.statMaxQueue.textContent = '0';
    DOM.statTellerUtil.textContent = '0.0%';
}

// Fungsi untuk mengupdate tampilan visual (DOM)
function updateUI() {
    // Update Jam
    DOM.simTimeClock.textContent = formatSimTime(currentTime);
    
    // Update Tampilan Teller
    DOM.tellersContainer.innerHTML = '';
    tellers.forEach(teller => {
        const tellerEl = document.createElement('div');
        tellerEl.classList.add('teller');
        tellerEl.classList.toggle('idle', teller.isIdle);
        tellerEl.classList.toggle('busy', !teller.isIdle);
        
        let status = 'Siaga';
        if (!teller.isIdle) {
            const customer = teller.currentCustomer;
            const transactionName = customer.transactionType.name;
            status = `Melayani #${customer.id} (${transactionName})`;
        }
        
        tellerEl.innerHTML = `
            <div class="teller-name">Teller ${teller.id}</div>
            <div class="teller-status">${status}</div>
        `;
        DOM.tellersContainer.appendChild(tellerEl);
    });
    
    // Update Tampilan Antrian
    DOM.queueContainer.innerHTML = '';
    customerQueue.forEach(customer => {
        const customerEl = document.createElement('div');
        customerEl.classList.add('customer-in-queue');
        customerEl.textContent = customer.id;
        DOM.queueContainer.appendChild(customerEl);
    });

    // Update Statistik Sederhana (real-time)
    DOM.statMaxQueue.textContent = stats.maxQueueLength;
    DOM.statTotalServed.textContent = stats.totalServed;
}

// Fungsi untuk menghitung statistik akhir
function calculateFinalStats(simDuration) {
    const avgWait = (stats.totalWaitTime / stats.totalServed) || 0;
    
    let totalTellerBusyTime = 0;
    tellers.forEach(teller => {
        totalTellerBusyTime += teller.totalBusyTime;
    });
    const avgUtilization = (totalTellerBusyTime / (tellers.length * simDuration)) * 100 || 0;

    DOM.statAvgWait.textContent = `${avgWait.toFixed(2)} menit`;
    DOM.statTellerUtil.textContent = `${avgUtilization.toFixed(2)}%`;
    
    console.log("--- Statistik Akhir ---");
    console.log(`Waktu Tunggu Rata-rata: ${avgWait.toFixed(2)} menit`);
    console.log(`Antrian Maksimal: ${stats.maxQueueLength}`);
    console.log(`Total Dilayani: ${stats.totalServed}`);
    console.log(`Utilitas Teller Rata-rata: ${avgUtilization.toFixed(2)}%`);
}

// --- Event Listeners ---

DOM.startSimButton.addEventListener('click', startSimulation);

// Event Listener untuk Search
DOM.logSearchInput.addEventListener('keyup', (e) => {
    currentSearchTerm = e.target.value;
    currentPage = 1; // Reset ke halaman 1 setiap kali mencari
    renderActivityLog();
});

// Panggil renderActivityLog saat pertama kali load untuk state kosong
renderActivityLog();