class Velocimeter {
    constructor() {
        this.watchId = null;
        this.wakeLock = null;
        this.logs = [];
        this.isRecording = false;
        this.startTime = null;
        this.totalDistance = 0;
        this.lastPos = null;

        // UI References
        this.ui = {
            speed: document.getElementById('speedValue'),
            gpsStatus: document.getElementById('gpsStatus'),
            gpsText: document.getElementById('gpsText'),
            accuracy: document.getElementById('accuracyVal'),
            logCount: document.getElementById('logCount'),
            timer: document.getElementById('timer'),
            dist: document.getElementById('distValue'),
            btnToggle: document.getElementById('btnToggle'),
            btnExport: document.getElementById('btnExport')
        };

        this.init();
    }

    init() {
        // Register Service Worker
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('sw.js')
                .then(() => console.log('SW Registered'))
                .catch(err => console.error('SW Fail', err));
        }

        // Event Listeners
        this.ui.btnToggle.addEventListener('click', () => this.toggleTracking());
        this.ui.btnExport.addEventListener('click', () => this.exportCSV());

        // Re-acquire WakeLock if visibility changes
        document.addEventListener('visibilitychange', async () => {
            if (this.wakeLock !== null && document.visibilityState === 'visible') {
                this.requestWakeLock();
            }
        });
    }

    async requestWakeLock() {
        try {
            if ('wakeLock' in navigator) {
                this.wakeLock = await navigator.wakeLock.request('screen');
            }
        } catch (err) {
            console.warn('Wake Lock error:', err);
        }
    }

    toggleTracking() {
        if (this.isRecording) {
            this.stop();
        } else {
            this.start();
        }
    }

    start() {
        if (!navigator.geolocation) {
            alert('Geolocation not supported');
            return;
        }

        this.isRecording = true;
        this.logs = [];
        this.totalDistance = 0;
        this.startTime = Date.now();
        this.lastPos = null;
        
        // UI Updates
        this.ui.btnToggle.innerText = "STOP";
        this.ui.btnToggle.classList.add('recording');
        this.ui.btnExport.disabled = true;
        this.ui.speed.innerText = "0.0";
        this.ui.gpsStatus.className = 'signal-indicator active-gps';
        this.ui.gpsText.innerText = "Tracking";
        
        this.requestWakeLock();
        this.timerInterval = setInterval(() => this.updateTimer(), 1000);

        const options = {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0
        };

        this.watchId = navigator.geolocation.watchPosition(
            this.handlePosition.bind(this),
            this.handleError.bind(this),
            options
        );
    }

    stop() {
        this.isRecording = false;
        navigator.geolocation.clearWatch(this.watchId);
        clearInterval(this.timerInterval);
        
        if (this.wakeLock) {
            this.wakeLock.release().then(() => this.wakeLock = null);
        }

        this.ui.btnToggle.innerText = "START";
        this.ui.btnToggle.classList.remove('recording');
        this.ui.gpsStatus.className = 'signal-indicator';
        this.ui.gpsText.innerText = "Standby";
        
        if (this.logs.length > 0) this.ui.btnExport.disabled = false;
    }

    handlePosition(pos) {
        const { latitude, longitude, speed, accuracy, heading, altitude } = pos.coords;
        
        // Update Accuracy
        this.ui.accuracy.innerText = Math.round(accuracy);

        // Speed logic (speed is m/s)
        let speedKmh = (speed || 0) * 3.6;
        if (speedKmh < 1.0) speedKmh = 0; // Filter noise
        this.ui.speed.innerText = speedKmh.toFixed(1);

        // Distance Calculation
        if (this.lastPos && speedKmh > 1) {
            const dist = this.calculateDistance(
                this.lastPos.latitude, this.lastPos.longitude,
                latitude, longitude
            );
            this.totalDistance += dist;
            this.ui.dist.innerText = this.totalDistance.toFixed(2);
        }
        this.lastPos = { latitude, longitude };

        // Logging
        this.logs.push({
            time: new Date().toISOString(),
            lat: latitude,
            lon: longitude,
            speed_kmh: speedKmh.toFixed(2),
            acc_m: Math.round(accuracy),
            alt_m: altitude ? Math.round(altitude) : 0,
            heading: heading || 0
        });

        this.ui.logCount.innerText = this.logs.length;
    }

    handleError(err) {
        console.warn('GPS Error', err);
        this.ui.gpsStatus.className = 'signal-indicator error-gps';
        this.ui.gpsText.innerText = "Lost Signal";
    }

    updateTimer() {
        const diff = Math.floor((Date.now() - this.startTime) / 1000);
        const h = Math.floor(diff / 3600).toString().padStart(2, '0');
        const m = Math.floor((diff % 3600) / 60).toString().padStart(2, '0');
        const s = (diff % 60).toString().padStart(2, '0');
        this.ui.timer.innerText = `${h}:${m}:${s}`;
    }

    calculateDistance(lat1, lon1, lat2, lon2) {
        const R = 6371; // Earth radius km
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                  Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                  Math.sin(dLon/2) * Math.sin(dLon/2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
        return R * c;
    }

    exportCSV() {
        if (!this.logs.length) return;
        
        const header = ["Timestamp", "Latitude", "Longitude", "Speed(km/h)", "Accuracy(m)", "Altitude(m)", "Heading"];
        const rows = this.logs.map(r => 
            `${r.time},${r.lat},${r.lon},${r.speed_kmh},${r.acc_m},${r.alt_m},${r.heading}`
        );

        const csvContent = "data:text/csv;charset=utf-8," + [header.join(','), ...rows].join('\n');
        const encodedUri = encodeURI(csvContent);
        
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `track_log_${new Date().getTime()}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
}

// Start App
window.addEventListener('DOMContentLoaded', () => new Velocimeter());