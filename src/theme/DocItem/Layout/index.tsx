import ReadingTools from '../../../components/ReadingTools';
import styles from '../../../components/ReadingTools.module.css';
import {PAGE_SIZE} from '../../../utils/pagination';
import {selectCategory,categoryLabel} from '../../../utils/categories';
import React from 'react';
import OriginalLayout from '@theme-original/DocItem/Layout';
import type {Props} from '@theme/DocItem/Layout';
import Link from '@docusaurus/Link';
import {useDoc} from '@docusaurus/plugin-content-docs/client';
import {useCollections} from '../../../components/Museum';
import {halls} from '../../../data/museum';
import ReadingImages from '../../../components/ReadingImages';

export default function ReadingLayout(props: Props) {
  const {metadata} = useDoc();
  const collections=useCollections();
  const current = collections.find(item => item.id === metadata.id);
  const hall = halls.find(item => item.id === current?.hall);
  const list = current ? selectCategory(collections,current.hall,current.category||'未分类').entries.filter(c=>c.category===current.category) : [];
  const i=list.findIndex(c=>c.id===metadata.id);
  const query=new URLSearchParams();
  if(current)query.set('category',current.category||'未分类');
  if(i>=PAGE_SIZE)query.set('page',String(Math.floor(i/PAGE_SIZE)+1));
  const archive=hall ? hall.href+'?'+query.toString() : '';
  return <ReadingImages key={metadata.id} readingKey={current?.readingKey}>
    {hall && <nav className="reader-path" aria-label="文章位置"><Link to="/halls/">四馆简介</Link><span aria-hidden="true">/</span><Link to={hall.href}>{hall.title}</Link>{current?.category && <><span aria-hidden="true">/</span><Link to={archive}>{categoryLabel(current.hall,current.category)}</Link></>}</nav>}
    <ReadingTools archive={archive} sharePath={current?.sharePath}/>
    <OriginalLayout {...props} />
    {i>=0 && list.length>1 && <nav aria-label="同类馆藏" className={styles.neighbors}>
      {list[i-1]&&<Link rel="prev" to={list[i-1].href}><small>上一篇</small>{list[i-1].title}</Link>}
      {list[i+1]&&<Link rel="next" to={list[i+1].href}><small>下一篇</small>{list[i+1].title}</Link>}
    </nav>}
  </ReadingImages>;
}
