#!/usr/bin/env node
import autocannon from 'autocannon';
import WebSocket from 'ws';

async function runAutocannon(url, title, durationSec = 3, connections = 10) {
  console.log(`\n>>> Benchmarking ${title} (${url})...`);
  return new Promise((resolve, reject) => {
    autocannon(
      {
        url,
        connections,
        duration: durationSec,
      },
      (err, result) => {
        if (err) return reject(err);
        const reqSec = result.requests.average;
        const p99 = result.latency.p99;
        const non2xx = result.non2xx;
        const errors = result.errors;
        console.log(`  Requests/sec: ${reqSec.toFixed(1)}`);
        console.log(`  Latency (p99): ${p99} ms`);
        console.log(`  Errors: ${errors}, Non-2xx: ${non2xx}`);
        resolve({ title, url, reqSec, p99, errors, non2xx });
      }
    );
  });
}

async function runWebSocketStressTest(clientCount = 10) {
  console.log(`\n>>> Testing Concurrent WebSocket Watch Party Room (${clientCount} clients)...`);
  const roomCode = `PERF-WS-${Date.now().toString().slice(-4)}`;
  const sockets = [];
  let joinedCount = 0;

  return new Promise((resolve, reject) => {
    let resolved = false;
    const connectedClients = new Set();

    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error(`WebSocket stress test timed out (connected: ${connectedClients.size}/${clientCount})`));
    }, 15000);

    function cleanup() {
      clearTimeout(timeout);
      for (const ws of sockets) {
        try {
          ws.on('error', () => {});
          if (ws.readyState === 1) { // WebSocket.OPEN
            ws.close();
          } else if (ws.readyState === 0) { // WebSocket.CONNECTING
            ws.on('open', () => {
              try { ws.close(); } catch {}
            });
          }
        } catch {
          // Ignore
        }
      }
    }

    for (let i = 0; i < clientCount; i++) {
      const ws = new WebSocket(`ws://127.0.0.1:8080/ws/party/${roomCode}`);
      sockets.push(ws);
      ws.on('error', () => {});

      ws.on('open', () => {
        ws.send(
          JSON.stringify({
            action: 'join',
            user: { id: `perf_user_${i}`, username: `PerfTester_${i}` },
          })
        );
      });

      ws.on('message', (data) => {
        try {
          const parsed = JSON.parse(data.toString());
          if (parsed.type === 'room_state') {
            connectedClients.add(i);
            if (connectedClients.size >= clientCount && !resolved) {
              resolved = true;
              console.log(`  All ${clientCount} WebSocket clients connected and synchronized successfully.`);
              setTimeout(() => {
                cleanup();
                resolve({ clients: clientCount, success: true });
              }, 200);
            }
          }
        } catch {
          // Ignore parse errors
        }
      });
    }
  });
}

async function main() {
  console.log('========================================================================================');
  console.log('                     VELCINE PERFORMANCE & LOAD TESTING AUDIT                          ');
  console.log('========================================================================================');

  const benchmarks = [
    { url: 'http://127.0.0.1:8080/api/health', title: 'Catalog Bridge Health (:8080)', connections: 10, durationSec: 3 },
    { url: 'http://127.0.0.1:8787/health', title: 'Rust Media Engine Health (:8787)', connections: 10, durationSec: 3 },
    { url: 'http://127.0.0.1:8080/api/catalog/status', title: 'Catalog Source Status (:8080)', connections: 10, durationSec: 3 },
    { url: 'http://127.0.0.1:8080/api/catalog/home', title: 'Catalog Home Rails Payload (:8080)', connections: 4, durationSec: 4 },
  ];

  const results = [];
  let allPass = true;

  for (const b of benchmarks) {
    try {
      const r = await runAutocannon(b.url, b.title, b.durationSec, b.connections);
      results.push(r);
      if (r.errors > 0 || r.non2xx > 0) {
        allPass = false;
      }
    } catch (err) {
      console.error(`Benchmark failed on ${b.title}:`, err.message);
      allPass = false;
    }
  }

  try {
    await runWebSocketStressTest(10);
    console.log(`  WebSocket Room Test: PASS (10 concurrent clients synchronized)`);
  } catch (err) {
    console.error('  WebSocket Room Stress Test FAILED:', err.message);
    allPass = false;
  }

  console.log('\n========================================================================================');
  if (allPass) {
    console.log('>>> PERFORMANCE & LOAD STATUS: ALL TARGETS PASSED CONCURRENCY BENCHMARKS <<<\n');
    process.exit(0);
  } else {
    console.log('>>> PERFORMANCE & LOAD STATUS: ONE OR MORE TARGETS ENCOUNTERED ERRORS <<<\n');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal benchmark error:', err);
  process.exit(1);
});
