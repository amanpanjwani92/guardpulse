// GuardPulse Parent Dashboard Application Logic

let ws = null;
let peerConnection = null;
let currentPairingCode = '';
let isAudioEnabled = true;
let currentFacingMode = 'back';
let currentMode = 'screen'; // 'screen' or 'camera'
let mediaRecorder = null;
let recordedChunks = [];
let isRecording = false;

// DOM elements
const pairingInput = document.getElementById('pairingInput');
const btnConnect = document.getElementById('btnConnect');
const deviceBadge = document.getElementById('deviceBadge');
const badgeText = document.getElementById('badgeText');
const remoteVideo = document.getElementById('remoteVideo');
const remoteAudio = document.getElementById('remoteAudio');
const videoPlaceholder = document.getElementById('videoPlaceholder');
const placeholderTitle = document.getElementById('placeholderTitle');
const placeholderDesc = document.getElementById('placeholderDesc');
const streamControls = document.getElementById('streamControls');

const btnModeScreen = document.getElementById('btnModeScreen');
const btnModeCamera = document.getElementById('btnModeCamera');
const btnAudioToggle = document.getElementById('btnAudioToggle');
const btnFlipCam = document.getElementById('btnFlipCam');
const btnSnapshot = document.getElementById('btnSnapshot');
const btnRecord = document.getElementById('btnRecord');
const btnFullscreen = document.getElementById('btnFullscreen');

const valBattery = document.getElementById('valBattery');
const valCharging = document.getElementById('valCharging');
const valNetwork = document.getElementById('valNetwork');
const valLatency = document.getElementById('valLatency');

// WebRTC Configuration using free Google public STUN servers
const rtcConfig = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
};

function connectWebSocket() {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${protocol}//${window.location.host}/ws`;

  ws = new WebSocket(wsUrl);

  ws.onopen = () => {
    console.log('[Parent] Connected to signaling server');
    if (currentPairingCode) {
      registerSession(currentPairingCode);
    }
  };

  ws.onmessage = async (event) => {
    try {
      const message = JSON.parse(event.data);

      switch (message.type) {
        case 'pair-status':
          updateChildStatus(message.childOnline);
          if (message.info) updateTelemetry(message.info);
          break;

        case 'child-connected':
          updateChildStatus(true);
          if (message.info) updateTelemetry(message.info);
          // Request current stream mode
          sendRemoteCommand('start-stream', { mode: currentMode, facing: currentFacingMode });
          break;

        case 'child-disconnected':
          updateChildStatus(false);
          closeWebRTC();
          break;

        case 'webrtc-offer':
          handleWebRTCOffer(message.sdp);
          break;

        case 'ice-candidate':
          handleIceCandidate(message.candidate);
          break;

        case 'telemetry':
          updateTelemetry(message.data);
          break;
      }
    } catch (e) {
      console.error('[Parent] Error handling message:', e);
    }
  };

  ws.onclose = () => {
    console.log('[Parent] WS disconnected, retrying in 3s...');
    setTimeout(connectWebSocket, 3000);
  };
}

function registerSession(code) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: 'register',
      role: 'parent',
      code: code
    }));
  }
}

function sendRemoteCommand(action, payload = {}) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: 'command',
      action,
      ...payload
    }));
  }
}

function updateChildStatus(isOnline) {
  if (isOnline) {
    deviceBadge.classList.add('online');
    badgeText.textContent = 'Child Online';
    btnModeScreen.disabled = false;
    btnModeCamera.disabled = false;
    streamControls.style.display = 'flex';
    placeholderTitle.textContent = 'Connecting Live Stream...';
    placeholderDesc.textContent = 'Negotiating WebRTC stream with child device.';
  } else {
    deviceBadge.classList.remove('online');
    badgeText.textContent = 'Child Offline';
    btnModeScreen.disabled = true;
    btnModeCamera.disabled = true;
    streamControls.style.display = 'none';
    videoPlaceholder.classList.remove('hidden');
    placeholderTitle.textContent = 'Child Device Offline';
    placeholderDesc.textContent = 'Make sure GuardPulse is running on the child phone.';
  }
}

function updateTelemetry(data) {
  if (data.battery !== undefined) {
    valBattery.textContent = `${data.battery}%`;
  }
  if (data.isCharging !== undefined) {
    valCharging.textContent = data.isCharging ? 'Yes ⚡' : 'No';
  }
  if (data.network !== undefined) {
    valNetwork.textContent = data.network;
  }
}

async function handleWebRTCOffer(offerSdp) {
  try {
    if (peerConnection) {
      peerConnection.close();
    }

    peerConnection = new RTCPeerConnection(rtcConfig);

    peerConnection.ontrack = (event) => {
      console.log('[Parent] Received remote track:', event.track.kind);
      if (event.track.kind === 'video') {
        remoteVideo.srcObject = event.streams[0];
        videoPlaceholder.classList.add('hidden');
      } else if (event.track.kind === 'audio') {
        remoteAudio.srcObject = event.streams[0];
        remoteAudio.play().catch(e => console.warn('Audio autoplay blocked, click to listen:', e));
      }
    };

    peerConnection.onicecandidate = (event) => {
      if (event.candidate && ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({
          type: 'ice-candidate',
          candidate: event.candidate
        }));
      }
    };

    await peerConnection.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: offerSdp }));
    const answer = await peerConnection.createAnswer();
    await peerConnection.setLocalDescription(answer);

    ws.send(JSON.stringify({
      type: 'webrtc-answer',
      sdp: answer.sdp
    }));

    // Monitor latency stats
    measureLatency();
  } catch (err) {
    console.error('[Parent] Failed to process WebRTC offer:', err);
  }
}

async function handleIceCandidate(candidate) {
  if (peerConnection && candidate) {
    try {
      await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (e) {
      console.error('[Parent] Add ICE candidate error:', e);
    }
  }
}

function closeWebRTC() {
  if (peerConnection) {
    peerConnection.close();
    peerConnection = null;
  }
  remoteVideo.srcObject = null;
  remoteAudio.srcObject = null;
  videoPlaceholder.classList.remove('hidden');
}

function measureLatency() {
  setInterval(async () => {
    if (peerConnection) {
      const stats = await peerConnection.getStats();
      stats.forEach(report => {
        if (report.type === 'candidate-pair' && report.currentRoundTripTime) {
          valLatency.textContent = `${Math.round(report.currentRoundTripTime * 1000)} ms`;
        }
      });
    }
  }, 2000);
}

// UI Event Listeners
btnConnect.addEventListener('click', () => {
  const code = pairingInput.value.trim();
  if (code.length === 6) {
    currentPairingCode = code;
    registerSession(code);
    btnConnect.textContent = 'Linked';
  } else {
    alert('Please enter a valid 6-digit pairing code.');
  }
});

btnModeScreen.addEventListener('click', () => {
  currentMode = 'screen';
  btnModeScreen.classList.add('active');
  btnModeCamera.classList.remove('active');
  btnFlipCam.style.display = 'none';
  sendRemoteCommand('switch-mode', { mode: 'screen' });
});

btnModeCamera.addEventListener('click', () => {
  currentMode = 'camera';
  btnModeCamera.classList.add('active');
  btnModeScreen.classList.remove('active');
  btnFlipCam.style.display = 'inline-flex';
  sendRemoteCommand('switch-mode', { mode: 'camera', facing: currentFacingMode });
});

btnFlipCam.addEventListener('click', () => {
  currentFacingMode = currentFacingMode === 'back' ? 'front' : 'back';
  sendRemoteCommand('flip-camera', { facing: currentFacingMode });
});

btnAudioToggle.addEventListener('click', () => {
  isAudioEnabled = !isAudioEnabled;
  remoteAudio.muted = !isAudioEnabled;
  btnAudioToggle.textContent = isAudioEnabled ? '🎙️' : '🔇';
  btnAudioToggle.classList.toggle('active', isAudioEnabled);
});

btnSnapshot.addEventListener('click', () => {
  if (!remoteVideo.videoWidth) {
    alert('No active video stream to capture.');
    return;
  }
  const canvas = document.createElement('canvas');
  canvas.width = remoteVideo.videoWidth;
  canvas.height = remoteVideo.videoHeight;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(remoteVideo, 0, 0, canvas.width, canvas.height);

  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png');
  a.download = `guardpulse-snapshot-${Date.now()}.png`;
  a.click();
});

btnRecord.addEventListener('click', () => {
  if (!remoteVideo.srcObject) {
    alert('No active stream to record.');
    return;
  }

  if (!isRecording) {
    recordedChunks = [];
    try {
      mediaRecorder = new MediaRecorder(remoteVideo.srcObject, { mimeType: 'video/webm;codecs=vp8,opus' });
    } catch (e) {
      mediaRecorder = new MediaRecorder(remoteVideo.srcObject);
    }

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) recordedChunks.push(e.data);
    };

    mediaRecorder.onstop = () => {
      const blob = new Blob(recordedChunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `guardpulse-recording-${Date.now()}.webm`;
      a.click();
      URL.revokeObjectURL(url);
    };

    mediaRecorder.start();
    isRecording = true;
    btnRecord.classList.add('recording');
    btnRecord.title = 'Stop Recording';
  } else {
    mediaRecorder.stop();
    isRecording = false;
    btnRecord.classList.remove('recording');
    btnRecord.title = 'Record Clip';
  }
});

btnFullscreen.addEventListener('click', () => {
  const box = document.getElementById('videoBox');
  if (!document.fullscreenElement) {
    box.requestFullscreen().catch(err => console.log(err));
  } else {
    document.exitFullscreen();
  }
});

// Initialize on page load
connectWebSocket();
