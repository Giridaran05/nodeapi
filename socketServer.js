const http = require('http');
const express = require('express');
const { Server } = require('socket.io');


function createRealtimeServer(port = process.env.REALTIME_PORT || 4001) {
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });


io.on('connection', (socket) => {
console.log('Realtime connected', socket.id);


socket.on('join', (payload) => {
socket.join('support');
socket.emit('message', { from: 'system', text: 'Connected to support.' });
});


socket.on('message', (msg) => {
console.log('message', msg);
io.to('support').emit('message', { from: 'agent', text: `Agent echo: ${msg.text}` });
});


socket.on('disconnect', (reason) => {
console.log('disconnect', socket.id, reason);
});
});


server.listen(port, () => console.log(`realtime server running on ${port}`));
}


module.exports = createRealtimeServer;