const http = require('http');

const token = 'token_superadmin_ruffneck_session_key';

async function runScan(targetEma, scope, interval = '1d') {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({ targetEma, scope, interval });
    const req = http.request('http://localhost:3000/api/scan/darvas-ema', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + token,
        'Content-Length': Buffer.byteLength(postData)
      }
    }, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve(JSON.parse(data)));
    });
    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

async function runDarvasW(stage, scope) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({ stage, scope });
    const req = http.request('http://localhost:3000/api/scan/darvasw', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + token,
        'Content-Length': Buffer.byteLength(postData)
      }
    }, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve(JSON.parse(data)));
    });
    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

async function main() {
  console.log('--- Testing Price Position Scanner (cross_today, scope: fno) ---');
  const resFno = await runScan('cross_today', 'fno');
  console.log('FNO cross_today count:', resFno.matches ? resFno.matches.length : 0);
  if (resFno.matches) {
    const b = resFno.matches.find(m => m.symbol === 'BOSCHLTD');
    console.log('BOSCHLTD in FNO cross_today:', b ? 'FOUND' : 'NOT FOUND');
    if (b) console.log(b);
  }

  console.log('--- Testing Price Position Scanner (cross_today, scope: universe) ---');
  const resUni = await runScan('cross_today', 'universe');
  console.log('Universe cross_today count:', resUni.matches ? resUni.matches.length : 0);
  if (resUni.matches) {
    const b = resUni.matches.find(m => m.symbol === 'BOSCHLTD');
    console.log('BOSCHLTD in Universe cross_today:', b ? 'FOUND' : 'NOT FOUND');
    if (b) console.log(b);
  }

  console.log('--- Testing DarvasW Scanner (stage: all, scope: universe) ---');
  const resDw = await runDarvasW('all', 'universe');
  console.log('DarvasW all count:', resDw.matches ? resDw.matches.length : 0);
  if (resDw.matches) {
    const b = resDw.matches.find(m => m.symbol === 'BOSCHLTD');
    console.log('BOSCHLTD in DarvasW:', b ? 'FOUND' : 'NOT FOUND');
    if (b) console.log(b);
  } else {
    console.log(resDw);
  }
}

main().catch(console.error);
