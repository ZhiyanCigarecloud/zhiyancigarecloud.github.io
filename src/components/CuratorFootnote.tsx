import React, {useId, useState} from 'react';
import styles from './CuratorFootnote.module.css';

type Props = {date: string; text: string; number: string};

export default function CuratorFootnote({date, text, number}: Props) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const [year, month, day] = date.split('-').map(Number);
  const label = `${year} 年 ${month} 月 ${day} 日`;
  return <span className={styles.group}>
    <button type="button" className={styles.marker} aria-expanded={open} aria-controls={id}
      aria-label={`补记 ${number}，${label}`} onClick={() => setOpen(wasOpen => !wasOpen)}>
      {number}
    </button>
    <span id={id} hidden={!open} className={styles.note}>
      <time dateTime={date}>{label}</time>补记
      <span className={styles.text}>{text}</span>
    </span>
  </span>;
}
