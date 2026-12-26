import { useEffect, useState } from 'react';
import { ErrorNotice, Field, Loading } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { useAction } from '../lib/hooks.js';

// This page supports the project report, so it is in English only.
const METHODS = {
  random: 'Random',
  nearest: 'Nearest',
  nearest_skilled: 'Nearest with the skill',
  weighted: 'Weighted score (this app)',
};
const WEIGHTS = [['distance', 'Distance'], ['skill', 'Skill'], ['trust', 'Trust']];
const START = { volunteers: 30, requests: 60, seed: 2026, weights: { distance: 0.4, skill: 0.35, trust: 0.25 } };

function Bars({ title, results, measure }) {
  const values = results.map((row) => ({ method: row.method, ...row[measure] }));
  const max = Math.max(...values.map((row) => row.mean + row.margin));
  const width = (value) => `${(value / max) * 100}%`;
  return (
    <figure className="bars">
      <figcaption>{title}</figcaption>
      <ul>
        {values.map((row) => {
          const text = `${row.mean.toFixed(1)} min`;
          return (
            <li key={row.method} title={`${METHODS[row.method]}: ${text}, 95% interval ${(row.mean - row.margin).toFixed(1)} to ${(row.mean + row.margin).toFixed(1)}`}>
              <span>{METHODS[row.method]}</span>
              <div className="bar-track">
                <i className={row.method === 'weighted' ? 'is-ours' : ''} style={{ width: width(row.mean) }} />
                <em style={{ left: width(row.mean - row.margin), width: width(row.margin * 2) }} />
              </div>
              <b>{text}</b>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

/** One plain sentence. It says "no clear difference" when the interval includes zero. */
function compare({ mean, margin }, other, what) {
  if (Math.abs(mean) <= margin || Math.abs(mean) < 0.05) return `Against “${other}”, there is no clear difference in the ${what}.`;
  const low = Math.abs(mean) - margin;
  const high = Math.abs(mean) + margin;
  return `Against “${other}”, the weighted score is ${Math.abs(mean).toFixed(1)} minutes ${mean < 0 ? 'faster' : 'slower'} in the ${what} (95% interval ${low.toFixed(1)} to ${high.toFixed(1)}).`;
}

export default function Research() {
  const [form, setForm] = useState(START);
  const [result, setResult] = useState(null);
  const run = useAction(async (values) => {
    setResult(await api('POST', '/simulate', { ...values, wards: 200, volunteers: Number(values.volunteers), requests: Number(values.requests), seed: Number(values.seed) }));
  });

  const { run: start } = run;
  useEffect(() => {
    start(START);
  }, [start]);

  const set = (key) => (event) => setForm((old) => ({ ...old, [key]: event.target.value }));
  const setWeight = (key) => (event) => setForm((old) => ({ ...old, weights: { ...old.weights, [key]: Number(event.target.value) } }));

  return (
    <div className="stack" lang="en">
      <div className="stack-tight">
        <h1>Which way of choosing a helper is fastest?</h1>
        <p className="prose">
          Four ways of choosing a volunteer are tested on 200 simulated wards. Each one meets the same people, requests and luck.
          These are simulated results, not measurements from a real ward.
        </p>
      </div>

      <form className="form panel" onSubmit={(event) => { event.preventDefault(); run.run(form); }}>
        <div className="field-pair">
          <Field label="Volunteers in the ward" type="number" min={5} max={80} value={form.volunteers} onChange={set('volunteers')} />
          <Field label="Requests in a day" type="number" min={10} max={120} value={form.requests} onChange={set('requests')} />
          <Field label="Seed" type="number" min={1} max={999999} value={form.seed} onChange={set('seed')} />
        </div>
        <div className="field-pair">
          {WEIGHTS.map(([key, label]) => (
            <label className="slider" key={key}>
              <span>{label} weight <b>{form.weights[key].toFixed(2)}</b></span>
              <input type="range" min={0} max={1} step={0.05} value={form.weights[key]} onChange={setWeight(key)} />
            </label>
          ))}
        </div>
        <ErrorNotice error={run.error} />
        <div><button type="submit" className="button button-main" disabled={run.busy}>Run simulation</button></div>
      </form>

      {!result ? run.busy && <Loading /> : (
        <section className="panel" aria-busy={run.busy}>
          <h2>Results</h2>
          <ul className="findings">
            <li>{compare(result.versus.nearest.median, 'Nearest', 'typical response')}</li>
            <li>{compare(result.versus.nearest_skilled.median, 'Nearest with the skill', 'typical response')}</li>
            <li>{compare(result.versus.nearest_skilled.slow, 'Nearest with the skill', 'slowest tenth of requests')}</li>
          </ul>
          <div className="bars-pair">
            <Bars title="Typical response (median minutes)" results={result.results} measure="median" />
            <Bars title="Slowest tenth of requests (minutes)" results={result.results} measure="slow" />
          </div>
          <p className="hint">Shorter is better. The thin line on each bar is the 95% interval.</p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Method</th>
                  <th scope="col" className="number">Median</th>
                  <th scope="col" className="number">Slowest tenth</th>
                  <th scope="col" className="number">Helped within 30 min</th>
                  <th scope="col" className="number">People asked</th>
                </tr>
              </thead>
              <tbody>
                {result.results.map((row) => (
                  <tr key={row.method}>
                    <th scope="row">{METHODS[row.method]}</th>
                    <td className="number">{row.median.mean.toFixed(1)} ± {row.median.margin.toFixed(1)}</td>
                    <td className="number">{row.slow.mean.toFixed(1)} ± {row.slow.margin.toFixed(1)}</td>
                    <td className="number">{(row.onTime.mean * 100).toFixed(1)}%</td>
                    <td className="number">{row.offers.mean.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
