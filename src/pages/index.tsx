import {categoryLabel} from '../utils/categories';
import React, {useEffect, useState} from 'react';
import searchStyles from './search.module.css';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import {useHistory} from '@docusaurus/router';
import useBrokenLinks from '@docusaurus/useBrokenLinks';
import {CuratorTips, useCollections} from '../components/Museum';
import {curator, halls} from '../data/museum';
import FossilPuzzle, {FOSSIL_EXIT_MS} from '../components/FossilPuzzle';

export default function Home() {
  const history = useHistory();
  const latest = useCollections().find(item => item.date && halls.some(hall => hall.id === item.hall));
  const latestHall = halls.find(hall => hall.id === latest?.hall);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => history.push('/halls/'), FOSSIL_EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [leaving, history]);
  function enter(event: React.MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    event.preventDefault();
    setLeaving(true);
  }
  useBrokenLinks().collectAnchor('curator');
  return <Layout title="首页" description={curator}>
    <main id="main-content" className="museum-home"><div className="hero-watermark" aria-hidden="true">奇妙夜</div>
      <section className="museum-hero" aria-labelledby="welcome-title">
        <div className="hero-copy">
          <p className="eyebrow"><span className="opening-dot" aria-hidden="true" />心中有绿色，出门便是草</p>
          <h1 id="welcome-title"><span>纸烟的博物馆</span><span className="hero-title-accent">奇妙夜<svg className="night-sky" viewBox="0 0 108 80" aria-hidden="true" fill="currentColor">
            <path d="M45 9a27 27 0 1 0 30 38A31 31 0 0 1 45 9Z"/>
            <path d="M72 3Q73 18 85 19Q73 20 72 35Q71 20 59 19Q71 18 72 3M92 32Q93 40 100 41Q93 42 92 50Q91 42 84 41Q91 40 92 32"/>
            <circle cx="16" cy="14" r="2"/><circle cx="79" cy="65" r="1.8"/>
          </svg></span></h1>
          <section className="curator-intro" id="curator" aria-labelledby="curator-title"><h2 id="curator-title">关于馆长</h2><p>{curator}</p></section>
          <Link className="visit-button" to="/halls/" onClick={enter} aria-disabled={leaving}>{leaving ? '正在入馆…' : '开始漫游'} <span aria-hidden="true">↗</span></Link>
          {leaving && <Link className="fossil-skip" to="/halls/">跳过动画 →</Link>}
          <Link to="/search/" className={searchStyles.homeLink + ' back-link'}>馆藏搜索 <span aria-hidden="true">↗</span></Link>
          <CuratorTips />
        </div>
        <figure className="hero-exhibit"><FossilPuzzle leaving={leaving} /></figure>
      </section>
      {latest && <aside className="home-update" aria-label="最新出土"><span>最新出土</span><time dateTime={latest.date}>{latest.date.replaceAll('-', '.')}</time><Link className="latest-collection" to={latest.href}><span>{latestHall?.title} · {categoryLabel(latest.hall,latest.category)} / </span><strong>{latest.title}</strong><span aria-hidden="true"> ↗</span></Link>
        <p style={{flexBasis: '100%', fontSize: 'inherit'}}><span style={{color: 'var(--museum-mineral)'}}>Tips：</span>连续点六下恐龙图标有彩蛋！</p>
      </aside>}
    </main>
  </Layout>;
}
