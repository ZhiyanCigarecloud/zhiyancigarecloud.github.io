import React, {useEffect, useMemo} from 'react';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import useBaseUrl from '@docusaurus/useBaseUrl';
import {useHistory, useLocation} from '@docusaurus/router';
import {DateLabel, useCollections} from '../components/Museum';
import {halls} from '../data/museum';
import {categoryLabel} from '../utils/categories';
import styles from './search.module.css';

type TextIndex = Record<string, string>;
const normalize = (text: string) => text.normalize('NFKC').toLowerCase();

function snippet(body: string, terms: string[]) {
  const hits = terms.map(term => body.toLowerCase().indexOf(term)).filter(position => position >= 0);
  const start = hits.length ? Math.max(0, Math.min(...hits) - 26) : 0;
  const end = Math.min(body.length, start + 116);
  return (start ? '…' : '') + body.slice(start, end) + (end < body.length ? '…' : '');
}

export default function CollectionSearch() {
  const collections = useCollections();
  const history = useHistory();
  const {search} = useLocation();
  const params = new URLSearchParams(search);
  const query = (params.get('q') || '').slice(0, 120);
  const hallFilter = params.get('hall') || '';
  const hallId = halls.some(hall => hall.id === hallFilter) ? hallFilter : '';
  const [index, setIndex] = React.useState<TextIndex | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);
  const indexURL = useBaseUrl('/collection-search.json');

  useEffect(() => {
    const request = new AbortController();
    fetch(indexURL, {signal: request.signal})
      .then(response => {
        if (!response.ok) throw new Error('Could not load collection search index');
        return response.json() as Promise<TextIndex>;
      })
      .then(setIndex)
      .catch(() => { if (!request.signal.aborted) setFailed(true); });
    return () => request.abort();
  }, [indexURL, attempt]);

  const phrase = normalize(query.trim());
  const terms = phrase.split(/\s+/).filter(Boolean);
  const results = useMemo(() => {
    if (!index || !phrase) return [];
    const words = phrase.split(/\s+/);
    return collections.flatMap(entry => {
      if (hallId && entry.hall !== hallId) return [];
      const hall = halls.find(item => item.id === entry.hall);
      const category = categoryLabel(entry.hall, entry.category);
      const title = normalize(entry.title);
      const context = normalize([hall?.title, category, entry.date, entry.specimen].join(' '));
      const body = index[entry.id] || '';
      const text = normalize(body);
      if (!words.every(word => title.includes(word) || context.includes(word) || text.includes(word))) return [];
      let score = title === phrase ? 100 : title.includes(phrase) ? 40 : 0;
      for (const word of words) {
        if (title.includes(word)) score += 8;
        else if (context.includes(word)) score += 3;
        else score += 1;
      }
      return [{entry, hall, category, body, score}];
    }).sort((a, b) => b.score - a.score);
  }, [collections, index, phrase, hallId]);

  return <Layout title="馆藏搜索" description="搜索四馆文章的标题和正文。">
    <main id="main-content" className={styles.page}>
      <h1>馆藏搜索</h1>
      <form className={styles.form} role="search" action="/search/" onSubmit={event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const next = new URLSearchParams();
        const keyword = String(data.get('q') || '').trim();
        const hall = String(data.get('hall') || '');
        if (keyword) next.set('q', keyword);
        if (hall) next.set('hall', hall);
        const suffix = next.toString();
        history.push(suffix ? '/search/?' + suffix : '/search/');
      }} key={search}>
        <label className={styles.keyword}>关键词
          <input type="search" name="q" defaultValue={query} maxLength={120} placeholder="搜文章标题或正文" required />
        </label>
        <label>展馆
          <select name="hall" defaultValue={hallId}>
            <option value="">全部展馆</option>
            {halls.map(hall => <option key={hall.id} value={hall.id}>{hall.title}</option>)}
          </select>
        </label>
        <button type="submit">搜索</button>
      </form>
      <p className={styles.status} role="status">
        {failed ? '暂时无法载入馆藏索引。' : phrase && (!index ? '正在载入馆藏索引…' :
          results.length ? `找到 ${results.length} 篇馆藏` : '没有找到匹配的馆藏。试试缩短关键词或选择全部展馆。')}
      </p>
      {failed && <button type="button" onClick={() => {setFailed(false); setAttempt(attempt + 1);}}>重试</button>}
      {results.length > 0 && <ul className={styles.results}>
        {results.map(({entry, hall, category, body}) => <li key={entry.id}>
          <h2><Link to={entry.href}>{entry.title}</Link></h2>
          <p className={styles.metadata}>
            <span>{[hall?.title, category].filter(Boolean).join(' · ')}</span>
            {entry.date && <DateLabel date={entry.date} label="" />}
          </p>
          {body && <p className={styles.snippet}>{snippet(body, terms)}</p>}
        </li>)}
      </ul>}
    </main>
  </Layout>;
}
