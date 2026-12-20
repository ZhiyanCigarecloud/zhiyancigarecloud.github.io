import type {Config, Plugin} from '@docusaurus/types';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import categories from './src/data/categories.json';
import labels from './src/data/categoryLabels.json';
import remarkWordCount from './src/utils/wordCount';
import type {Options, ThemeConfig} from '@docusaurus/preset-classic';
import type {LoadedContent} from '@docusaurus/plugin-content-docs';

function museumCollections(): Plugin {
  const numbers: Record<string, number> = {};
  const entries: {path:string; title:string; slug:string; hall:string; category:string; number:string; date:string}[] = [];
  return {
    name: 'museum-collections',
    async postBuild({outDir}) {
      await writeFile(join(outDir, 'admin', 'catalog.json'), JSON.stringify({
        sha: process.env.GITHUB_SHA, numbers, categories, entries, labels,
      }));
    },
    allContentLoaded({allContent, actions}) {
      const docs = Object.values(allContent['docusaurus-plugin-content-docs'] || {})
        .flatMap(content => (content as LoadedContent).loadedVersions.flatMap(version => version.docs))
        .filter(doc => !doc.unlisted);
      for (const {frontMatter: f, title, source, slug} of docs) {
        entries.push({
          path:source.replace(/^@site\//,''), title, slug:slug.replace(/^\//,''),
          hall:String(f.museum_hall), category:String(f.category || ''),
          number:String(f.specimen), date:String(f.date || ''),
        });
        const key = f.museum_hall + '/' + (f.category || '');
        numbers[key] = Math.max(numbers[key] || 0, Number(f.specimen) || 0);
      }
      actions.setGlobalData(docs.map(doc => ({
        id: doc.id,
        title: doc.title,
        description: doc.description,
        href: doc.permalink,
        hall: String(doc.frontMatter.museum_hall || ''),
        category: String(doc.frontMatter.category || ''),
        specimen: String(doc.frontMatter.specimen || '—'),
        date: String(doc.frontMatter.date || ''),
      })).sort((a, b) => b.date.localeCompare(a.date) || a.specimen.localeCompare(b.specimen)));
    },
  };
}

const config: Config = {
  title: '纸烟的博物馆奇妙夜',
  favicon: 'img/brand-origami-rex.png',
  tagline: '一只叫纸烟的恐龙，在这里收藏学习、探索、小说诗歌与杂谈感悟。',
  url: 'https://zhiyancigarecloud.github.io',
  baseUrl: '/',
  organizationName: 'ZhiyanCigarecloud',
  projectName: 'zhiyancigarecloud.github.io',
  trailingSlash: true,
  onBrokenLinks: 'throw',
  i18n: {defaultLocale: 'zh-Hans', locales: ['zh-Hans']},
  plugins: [museumCollections],
  presets: [['classic', {
    docs: {
      path: 'content',
      remarkPlugins: [[remarkWordCount, {labels}]],
      routeBasePath: 'collection',
      sidebarPath: false,
      showLastUpdateAuthor: false,
      showLastUpdateTime: false,
    },
    blog: false,
    theme: {customCss: ['./src/css/custom.css', './src/css/gallery.css']},
  } satisfies Options]],
  themeConfig: {
    colorMode: {defaultMode: 'light', disableSwitch: false, respectPrefersColorScheme: true},
    navbar: {title: '纸烟的博物馆奇妙夜', items: []},
    footer: {style: 'light', links: []},
    metadata: [{name: 'theme-color', content: '#f1e6d2'}],
  } satisfies ThemeConfig,
};
export default config;
