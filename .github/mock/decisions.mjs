import { createServer } from 'node:http';

const scenario = process.env.SCENARIO;
let calls = 0;

createServer(async (req, res) => {
  if (req.url === '/health') return res.end('ok');
  let raw = '';
  for await (const chunk of req) raw += chunk;
  calls++;
  const body = JSON.parse(raw);
  const jev = req.url.startsWith('/v1/systemone');
  const ids = jev ? Object.keys(body.questions) : body.questions.map((question) => question.name);
  const data = jev ? body.state : body.input[0].content[0].data;
  // One line per request; JSON.stringify keeps any untrusted text on that line.
  console.log(JSON.stringify({ calls, url: req.url, model: body.model, questions: ids.length, input: data }));
  const answers = (probability) =>
    jev
      ? Object.fromEntries(ids.map((id) => [id, { type: 'noul', noul: probability }]))
      : ids.map((name) => ({ type: 'predicate', name, probability }));
  const send = (status, json, headers = {}) => {
    res.writeHead(status, { 'content-type': 'application/json', ...headers });
    res.end(JSON.stringify(json));
  };
  switch (scenario) {
    case 'retry-429':
      return calls === 1 ? send(429, {}, { 'retry-after': '1' }) : send(200, { model: 'mock', answers: answers(0.9) });
    case 'always-429':
      return send(429, { error: 'rate limited' }, { 'retry-after': '1' });
    case 'retry-503':
      return calls < 3 ? send(503, {}) : send(200, { model: 'mock', answers: answers(0.9) });
    case 'hang':
      return; // never answers: the action's timeout must fire
    case 'redirect':
      res.writeHead(302, { location: 'https://example.com/v1/decisions' });
      return res.end();
    case 'bad-shape':
      return send(200, { model: 'mock', answers: { l0: 0.9 } });
    case 'all-refused':
      return send(200, { model: 'mock', answers: ids.map((name) => ({ type: 'refusal', name })) });
    case 'out-of-range':
      return send(200, { model: 'mock', answers: answers(1.7) });
    default: // capture, jev-capture
      return send(200, { model: 'mock\r\nlabels=["pwned"]`|', answers: answers(0.5) });
  }
}).listen(8787, '127.0.0.1');
