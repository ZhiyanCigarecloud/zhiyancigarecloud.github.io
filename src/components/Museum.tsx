import Head from '@docusaurus/Head';
import {categoryLabel} from '../utils/categories';
import React, {useEffect, useRef, useState} from 'react';
import Link from '@docusaurus/Link';
import Layout from '@theme/Layout';
import useIsBrowser from '@docusaurus/useIsBrowser';
import useBaseUrl from '@docusaurus/useBaseUrl';
import {useLocation, useHistory} from '@docusaurus/router';
import {usePluginData} from '@docusaurus/useGlobalData';
import {halls, tips, updated, type HallId} from '../data/museum';
import {paginate} from '../utils/pagination';
import styles from './RainbowBrand.module.css';
import ThemeToggle from './ThemeToggle';
import {selectCategory} from '../utils/categories';

export function DateLabel({date = updated, label = '更新于'}: {date?: string; label?: string}) {
  if (!date) return null;
  const [year, month, day] = date.slice(0, 10).split('-');
  return <span className="date-label">{label} <time dateTime={date}>{year}年{Number(month)}月{day ? `${Number(day)}日` : ''}</time></span>;
}

function MuseumBrand(){
  const history=useHistory();
  const {pathname}=useLocation();
  const brandImage=useBaseUrl('/img/brand-origami-rex.png');
  const [rainbow,setRainbow]=useState(false);
  const [animateIcon,setAnimateIcon]=useState(false);
  const iconClass=`museum-brand-symbol ${styles.icon}${animateIcon ? ` ${styles.flip}` : ''}`;
  const taps=useRef(0);
  const timer=useRef<number | undefined>(undefined);
  useEffect(()=>{
    try { setRainbow(sessionStorage.getItem('museum.rainbow')==='yes'); } catch {}
    return ()=>{window.clearTimeout(timer.current); taps.current=0;};
  },[pathname]);
  function tap(event:React.MouseEvent){
    if(event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    window.clearTimeout(timer.current);
    if(++taps.current===6){
      taps.current=0;
      setAnimateIcon(true);
      setRainbow(!rainbow);
      try { sessionStorage.setItem('museum.rainbow',rainbow?'no':'yes'); } catch {}
      return;
    }
    timer.current=window.setTimeout(()=>{
      const single=taps.current===1;
      taps.current=0;
      if(single){
        if(pathname==='/') window.scrollTo(0,0);
        else history.push('/');
      }
    },550);
  }
  return <Link to="/" className={rainbow?'museum-brand '+styles.rainbow:'museum-brand'}
    aria-label="纸烟的博物馆奇妙夜，返回首页" draggable={false}>
    {rainbow ? <svg className={iconClass} viewBox="0 0 256 256" width="44" height="44" aria-hidden="true" onClick={tap}>
      <path fill="var(--red)" d="M184 42 235 53 243 68 241 70 200 76 236 92 229 100 186 92 171 65Z"/>
      <path fill="var(--orange)" d="M179 42 166 63 182 103 177 119 170 106 148 84 157 56Z"/>
      <path fill="var(--gold)" d="M178 122 194 124 199 134 196 146 190 130 173 134Z"/>
      <path fill="var(--green)" d="M144 87 168 108 176 123 158 154 148 130 102 111Z"/>
      <path fill="var(--blue)" d="M101 113 145 137 157 161 122 189 129 203 151 209 166 215 111 215 102 188 121 161 107 149Z"/>
      <path fill="var(--violet)" d="M13 153 99 112 102 145Z"/>
    </svg> : <img className={iconClass} src={brandImage} width="44" height="44" alt="" aria-hidden="true" draggable={false} onClick={tap}/>}
    <span className={'museum-brand-text '+styles.title}>纸烟的博物馆奇妙夜</span>
  </Link>;
}

export function MuseumHeader() {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();
  const {pathname} = useLocation();
  const isHome = pathname === '/';
  return <header className="museum-header">
    <MuseumBrand />
    {!isHome && <><nav className="desktop-navigation" aria-label="主要导航">
      <Link to="/" aria-current={isHome ? 'page' : undefined}>首页</Link>
      <Link to="/halls/" aria-current={pathname === '/halls/' ? 'page' : undefined}>四馆简介</Link>
      <Link to="/search/" aria-current={pathname === '/search/' ? 'page' : undefined}>馆藏搜索</Link>
      <Link to="/resources/" aria-current={pathname === '/resources/' ? 'page' : undefined}>资源整合</Link>
      <Link to="/other/" aria-current={pathname === '/other/' ? 'page' : undefined}>其他</Link>
      <Link to="/contact/" aria-current={pathname === '/contact/' ? 'page' : undefined}>找到我</Link>
    </nav>
    <button className="menu-toggle" aria-label="打开游览菜单" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>导览 <span aria-hidden="true">☰</span></button>
    <dialog className="museum-menu" ref={dialog} aria-label="导航菜单" onClick={event => { if (event.target === dialog.current) close(); }}>
      <div className="menu-inner">
        <button autoFocus className="menu-close" onClick={close}>关闭导航 ×</button>
        <nav aria-label="手机导航">
          <Link to="/" onClick={close}>首页</Link>
          <Link to="/halls/" onClick={close}>四馆简介</Link>
          <Link to="/search/" onClick={close}>馆藏搜索</Link>
          <Link to="/resources/" onClick={close}>资源整合</Link>
          <Link to="/other/" onClick={close}>其他</Link>
          <Link to="/contact/" onClick={close}>找到我</Link>
        </nav>
      </div>
    </dialog></>}
    <ThemeToggle />
  </header>;
}

export function MuseumFooter() {
  return <footer className="museum-footer"><span>© {new Date().getFullYear()} 纸烟的博物馆奇妙夜</span></footer>;
}

export function CuratorTips() {
  const [index, setIndex] = useState(0);
  const tip = tips[index];
  if (!tip) return null;
  return <aside className="curator-tips" aria-label="馆长小记">
    <div className="tips-label"><span>馆长小记</span><span aria-hidden="true">{index + 1} / {tips.length}</span></div>
    <p aria-live="polite" aria-atomic="true">{tip.text}</p>
    <div className="tips-bottom"><DateLabel date={tip.date} /><button type="button" onClick={() => setIndex(current => (current + 1) % tips.length)} disabled={tips.length < 2}>换一条 ↻</button></div>
  </aside>;
}

export type Collection = {sharePath?:string;readingKey?:string; id: string; title: string; description: string; href: string; hall: string; category: string; specimen: string; date: string};
export function useCollections() {
  return usePluginData('museum-collections') as Collection[];
}

export function HallPage({hallId}: {hallId: HallId}) {
  const hall = halls.find(item => item.id === hallId)!;
  const {search} = useLocation();
  const isBrowser = useIsBrowser();
  const params = new URLSearchParams(isBrowser ? search : '');
  const collections = useCollections();
  const {categories, category, entries} = selectCategory(collections, hallId, params.get('category'));
  const categoryCounts = new Map(categories.map(item => [item, collections.filter(entry => entry.hall === hallId && (entry.category || '未分类') === item).length]));
  const {page, totalPages, items} = paginate(entries, params.get('page'));
  const heading = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  const positionKey='museum:archive:'+JSON.stringify([hallId,category,page]);
  function rememberList(){
    try{sessionStorage.setItem(positionKey,String(window.scrollY));}catch{}
  }
  useEffect(() => {
    if (!isBrowser) return;
    const first=firstRender.current;
    firstRender.current=false;
    if(first || search){
      try{
        const y=sessionStorage.getItem(positionKey);
        if(y!==null){
          sessionStorage.removeItem(positionKey);
          const frame=requestAnimationFrame(()=>window.scrollTo({top:Number(y),behavior:'instant'}));
          return ()=>cancelAnimationFrame(frame);
        }
      }catch{}
    }
    if(first)return;
    heading.current?.focus({preventScroll: true});
    heading.current?.scrollIntoView({block: 'start'});
  }, [page, category, isBrowser, positionKey, search]);
  const pageUrl = (number: number, selected = category) => {
    const query = new URLSearchParams();
    if (selected) query.set('category', selected);
    if (number > 1) query.set('page', String(number));
    const value = query.toString();
    return hall.href + (value ? `?${value}` : '');
  };
  return <Layout title={hall.title} description={hall.description}>
    <main id="main-content" className="hall-page reading-wrap">
      <Link to="/halls/" className="back-link">← 返回四馆简介</Link>
      <header className="hall-heading">
        {categories.length === 0 && <span className="eyebrow">{hall.subject}</span>}
        <h1 ref={heading} tabIndex={-1}>{hall.title}</h1><p>{hall.description}</p>
        {categories.length > 0 && <nav className="archive-categories" aria-label={`${hall.title}文章分类`}>
          {categories.map(item => <Link key={item} to={pageUrl(1, item)} aria-current={category === item ? 'page' : undefined} aria-label={`${categoryLabel(hallId,item)}，${categoryCounts.get(item)}篇馆藏`}>{categoryLabel(hallId,item)}<span className="category-count">{categoryCounts.get(item)}</span></Link>)}
        </nav>}
      </header>
      <div className="archive-section-heading"><h2>{categoryLabel(hallId,category) || hall.subject}</h2><span>共 {entries.length} 篇馆藏</span></div>
      <section className="archive-list" aria-label={`${hall.title}馆藏目录`}>
        {items.length ? <ol>{items.map(item => <li key={item.id}><Link to={item.href} onClick={rememberList}><span className="specimen-number">{item.specimen}</span><span className="specimen-title">{item.category && !category && <span className="archive-category-label">{categoryLabel(hallId,item.category)} · </span>}{item.title}</span></Link><DateLabel date={item.date} label="" /><span className="archive-arrow" aria-hidden="true">↗</span></li>)}</ol> : <p className="empty-hall">{category ? `暂时还没有${categoryLabel(hallId,category)}，等待下一次发掘。` : '尚无馆藏，等待下一次发掘。'}</p>}
      </section>
      {entries.length > 0 && <nav className="archive-pagination" aria-label="馆藏目录分页">
        {page > 1 ? <Link rel="prev" to={pageUrl(page - 1)}>← 上一页</Link> : <span aria-disabled="true">← 上一页</span>}
        <span aria-current="page">第 {page} / {totalPages} 页</span>
        {page < totalPages ? <Link rel="next" to={pageUrl(page + 1)}>下一页 →</Link> : <span aria-disabled="true">下一页 →</span>}
      </nav>}
    </main>
  </Layout>;
}

export function LegacyRedirect({to}: {to: string}) {
  const history = useHistory();
  useEffect(() => {history.replace(to);}, [history, to]);
  return <Layout title="继续漫游"><Head><meta name="robots" content="noindex,follow" /></Head><main className="reading-wrap"><Link to={to}>继续漫游 →</Link></main></Layout>;
}
