# 🛡️ GuardPulse (Free AirDroid Parental Control Alternative)

**GuardPulse** is a 100% free, self-hosted, and open-source alternative to **AirDroid Parental Control**. It eliminates paid subscriptions while providing real-time screen mirroring, remote camera switching, and live audio monitoring.

---

## 🌟 Key Features

- **📺 Live Screen Mirroring**: Real-time view of child's screen using WebRTC (latency < 300ms).
- **📷 Remote Camera**: Remote live video feed with Front Camera / Rear Camera switching.
- **🎙️ One-Way Live Audio**: Listen in real-time to the child's surroundings via microphone.
- **📸 Snapshots & Video Recording**: Capture high-resolution screenshots and record video clips directly from the dashboard.
- **🔋 Device Telemetry**: Real-time battery %, charging indicator, and network connection status.
- **🔗 Simple 6-Digit Pairing**: Secure and effortless connection between Parent Dashboard and Child device.
- **💰 100% Free Forever**: No hidden limits, no subscriptions, works on local Wi-Fi or free cloud hosting.

---

## 🚀 Quick Start (Running the Server)

### 1. Install Dependencies
Run in terminal (with pnpm):
```bash
cd /data/user/0/ai.antigem/files/home/projects/guardpulse
pnpm install
```

### 2. Start the Server
```bash
pnpm start
```
By default, the server runs on port **3000**:
- **Parent Dashboard**: `http://localhost:3000`
- **Child Simulator (Instant Test)**: `http://localhost:3000/client-demo.html`

---

## 🧪 Instant Browser Testing (No APK Required)

You can test the entire streaming system right now between two browser tabs or two devices on the same Wi-Fi:

1. Start the server: `node server.js`
2. Open **Parent Dashboard** in Tab 1: `http://localhost:3000`
3. Open **Child Web Simulator** in Tab 2: `http://localhost:3000/client-demo.html`
4. On the Child Simulator, click **"Start Sharing (Screen & Audio)"**.
5. On the Parent Dashboard, enter code `778899` and click **"Connect"**.
6. You will see live screen mirroring, remote camera switching, and hear live audio!

---

## 📱 Compiling the Android Child APK

The Android source code is located in `android/`.

### Free Cloud Build (GitHub Actions - Recommended):
1. Create a free GitHub repository.
2. Push this `guardpulse` project to your repository:
   ```bash
   git init
   git add .
   git commit -m "Initial commit of GuardPulse"
   git remote add origin https://github.com/your-username/guardpulse.git
   git push -u origin main
   ```
3. GitHub Actions will automatically compile the APK and give you a direct download link under the **Actions** tab (`GuardPulse-Child-Debug-APK`).
4. Install the downloaded `.apk` on the child device.
