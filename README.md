# OGXmeet — Meet. Think. Visualize.

A full-stack starter application for virtual meetings and collaborative data visualization.

## Requirements
- Node.js 18+
- npm
- A modern browser (Chrome or Edge recommended)

## Run locally
```bash
npm install
npm run dev
```
Open the Vite URL shown in the terminal (usually http://localhost:5173). The signaling server runs on http://localhost:4000.

## Implemented in this starter
- Responsive OGXmeet workspace UI.
- Room creation and room-code joining.
- WebRTC peer-to-peer audio/video signaling for small group demonstrations.
- Camera and microphone controls.
- Screen sharing (browser-supported display capture).
- Participant list, meeting chat, grid and virtual-table presentation layouts.
- CSV, XLSX/XLS and JSON import; data preview and text filtering.
- Interactive bar, line, area, pie, donut and scatter charts.
- Chart title, axis selection, palette changes, CSV export.
- Dashboard data broadcast to other clients in the same room.

## Important engineering limitations
1. The current WebRTC implementation uses a peer-to-peer mesh. It is appropriate for a small demo, not a large meeting. For scalable multi-party rooms, deploy an SFU such as LiveKit, mediasoup or Janus and configure TURN servers.
2. The virtual-table mode is a presentation layout. It does not yet perform AI person segmentation or background removal. For that, integrate a supported real-time segmentation model (for example MediaPipe Image Segmenter) and composite each participant's video stream using a canvas/WebGL pipeline.
3. AI eye-contact correction is not implemented. It requires a dedicated face/eye landmark and gaze-estimation pipeline, careful quality evaluation, and explicit participant consent. Do not label a visual placeholder as a working gaze model.
4. The charts currently synchronize imported dataset state. For fully synchronized collaborative chart interactions, broadcast chart configuration, filters, and selection events and apply them consistently on every client.
5. Use HTTPS in production for camera, microphone, and screen capture. Configure authentication, authorization, rate limits, TURN, logging, and secure room access before public deployment.

## Production architecture recommendation
- Frontend: React + Vite
- Realtime signaling: Socket.IO
- Media plane: LiveKit / mediasoup SFU
- Data visualization: Recharts
- Import pipeline: Papa Parse + SheetJS
- Persistence: PostgreSQL or MongoDB
- Authentication: secure session/OAuth
- AI media processing: MediaPipe segmentation + a separately evaluated gaze model

## Notes
This is a runnable educational starter, not a production-hardened conferencing service. WebRTC connectivity depends on browser/network NAT conditions; STUN alone is not sufficient for every network.
