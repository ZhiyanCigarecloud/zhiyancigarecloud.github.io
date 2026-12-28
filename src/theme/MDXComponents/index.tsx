import React from 'react';
import MDXComponents from '@theme-original/MDXComponents';
import CuratorFootnote from '../../components/CuratorFootnote';

function PhotoLink({href, children}: {href:string; children:React.ReactNode}) {
  return <a href={href}>{children}</a>;
}

export default {...MDXComponents, CuratorFootnote, PhotoLink};
