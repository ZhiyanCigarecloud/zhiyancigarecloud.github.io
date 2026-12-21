import React from 'react';
import OriginalContent from '@theme-original/DocItem/Content';
import type {Props} from '@theme/DocItem/Content';
import {useDoc} from '@docusaurus/plugin-content-docs/client';
import styles from './styles.module.css';

export default function CollectionContent(props: Props) {
  const {frontMatter} = useDoc();
  const {curator_note: note, curator_note_date: date} = frontMatter as typeof frontMatter & {
    curator_note?: unknown;
    curator_note_date?: unknown;
  };
  if (typeof note !== 'string' || !note.trim() || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return <OriginalContent {...props} />;
  }

  const [year, month, day] = date.split('-').map(Number);
  return <>
    <OriginalContent {...props} />
    <details className={styles.note}>
      <summary><time dateTime={date}>{year} 年 {month} 月 {day} 日</time>补记</summary>
      <p>{note}</p>
    </details>
  </>;
}
