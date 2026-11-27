const http = require('http');
const path = require('path');
const fs = require('fs');

let express;
let WebSocketServer;

try {
  express = require('express');
} catch (e) {
  express = null;
}

try {
  WebSocketServer = require('ws').WebSocketServer;
} catch (e) {
  WebSocketServer = null;
}

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

// Pairing state: stores sessions by 6-digit pairing code
// Map<string, { child: WebSocket|null, parent: WebSocket|null, info: object }>
const sessions = new Map();

function createServer() {
  let app;
  let server;

  if (express) {
    app = express();
    app.use(express.static(PUBLIC_DIR));
    app.use(express.json());

    // API to get active sessions / health
    app.get('/api/status', (req, res) => {
      const activeSessions = [];
      for (const [code, sess] of sessions.entries()) {
        activeSessions.push({
          code,
          hasChild: !!sess.child,
          hasParent: !!sess.parent,
          info: sess.info || {}
        });
      }
      res.json({
        status: 'online',
        activeSessions: activeSessions.length,
        sessions: activeSessions
      });
    });

    server = http.createServer(app);
  } else {
    // Pure Node.js fallback server for zero-dependency static serving
    server = http.createServer((req, res) => {
      let reqPath = req.url.split('?')[0];
      if (reqPath === '/' || reqPath === '') reqPath = '/index.html';
      const filePath = path.join(PUBLIC_DIR, reqPath);

      if (!fs.existsSync(filePath)) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('404 Not Found');
        return;
      }

      const ext = path.extname(filePath);
      const mimeTypes = {
        '.html': 'text/html',
        '.css': 'text/css',
        '.js': 'text/javascript',
        '.json': 'application/json',
        '.png': 'image/png',
        '.svg': 'image/svg+xml'
      };

      res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
  }

  // Setup WebSocket Server
  if (WebSocketServer) {
    const wss = new WebSocketServer({ server, path: '/ws' });

    wss.on('connection', (ws) => {
      let userRole = null; // 'child' | 'parent'
      let userPairingCode = null;

      ws.on('message', (data, isBinary) => {
        // Binary relay (Audio PCM or Frame buffers)
        if (isBinary) {
          if (userRole === 'child' && userPairingCode) {
            const sess = sessions.get(userPairingCode);
            if (sess && sess.parent && sess.parent.readyState === 1) {
              sess.parent.send(data, { binary: true });
            }
          }
          return;
        }

        try {
          const message = JSON.parse(data.toString());

          switch (message.type) {
            case 'register': {
              const { role, code } = message;
              if (!code) return;

              userRole = role;
              userPairingCode = code;

              let sess = sessions.get(code);
              if (!sess) {
                sess = { child: null, parent: null, info: {} };
                sessions.set(code, sess);
              }

              if (role === 'child') {
                sess.child = ws;
                console.log(`[GuardPulse] Child device connected with pairing code: ${code}`);
                // Notify parent if already online
                if (sess.parent && sess.parent.readyState === 1) {
                  sess.parent.send(JSON.stringify({ type: 'child-connected', info: sess.info }));
                }
              } else if (role === 'parent') {
                sess.parent = ws;
                console.log(`[GuardPulse] Parent dashboard connected with pairing code: ${code}`);
                // Notify parent about child status
                ws.send(JSON.stringify({
                  type: 'pair-status',
                  childOnline: !!sess.child && sess.child.readyState === 1,
                  info: sess.info
                }));
              }
              break;
            }

            // WebRTC Signaling: offer, answer, ice-candidate
            case 'webrtc-offer':
            case 'webrtc-answer':
            case 'ice-candidate': {
              if (!userPairingCode) return;
              const sess = sessions.get(userPairingCode);
              if (!sess) return;

              const target = userRole === 'child' ? sess.parent : sess.child;
              if (target && target.readyState === 1) {
                target.send(JSON.stringify(message));
              }
              break;
            }

            // Remote Commands: 'start-screen', 'stop-screen', 'switch-camera', etc.
            case 'command': {
              if (userRole === 'parent' && userPairingCode) {
                const sess = sessions.get(userPairingCode);
                if (sess && sess.child && sess.child.readyState === 1) {
                  sess.child.send(JSON.stringify(message));
                }
              }
              break;
            }

            // Telemetry: Battery %, Charging, Network, Screen on/off
            case 'telemetry': {
              if (userRole === 'child' && userPairingCode) {
                const sess = sessions.get(userPairingCode);
                if (sess) {
                  sess.info = { ...sess.info, ...message.data };
                  if (sess.parent && sess.parent.readyState === 1) {
                    sess.parent.send(JSON.stringify({ type: 'telemetry', data: sess.info }));
                  }
                }
              }
              break;
            }
          }
        } catch (err) {
          console.error('[GuardPulse] WS message parse error:', err.message);
        }
      });

      ws.on('close', () => {
        if (userPairingCode) {
          const sess = sessions.get(userPairingCode);
          if (sess) {
            if (userRole === 'child' && sess.child === ws) {
              sess.child = null;
              if (sess.parent && sess.parent.readyState === 1) {
                sess.parent.send(JSON.stringify({ type: 'child-disconnected' }));
              }
            } else if (userRole === 'parent' && sess.parent === ws) {
              sess.parent = null;
            }

            if (!sess.child && !sess.parent) {
              sessions.delete(userPairingCode);
            }
          }
        }
      });
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`=======================================================`);
    console.log(`🛡️  GuardPulse Server Running`);
    console.log(`📡 Local Parent Dashboard: http://localhost:${PORT}`);
    console.log(`📱 Web Simulator / Test:  http://localhost:${PORT}/client-demo.html`);
    console.log(`=======================================================`);
  });
}

createServer();
