import readingPhotos from './src/utils/readingPhotos';
import type {Config, Plugin} from '@docusaurus/types';
import {writeFile, readFile} from 'node:fs/promises';
import {load as loadHTML} from 'cheerio';
import {join} from 'node:path';
import categories from './src/data/categories.json';
import labels from './src/data/categoryLabels.json';
import remarkWordCount, {articleHeadings} from './src/utils/wordCount';
import datedFootnotes from './src/utils/datedFootnotes';
import type {Options, ThemeConfig} from '@docusaurus/preset-classic';
import type {LoadedContent} from '@docusaurus/plugin-content-docs';

// Derive the displayed numbers once for both MDX captions and archive links.
import {readdirSync,readFileSync} from 'node:fs';
function buildNumbers(){
  const yaml=require('js-yaml');
  const root=join(__dirname,'content');
  const records=readdirSync(root,{recursive:true,encoding:'utf8'})
    .filter(path=>/\.mdx?$/.test(path)).map(path=>{
      const header=readFileSync(join(root,path),'utf8').split(/^---\s*$/m)[1];
      return yaml.load(header,{schema:yaml.JSON_SCHEMA});
    }).filter(f=>f?.museum_hall && !f.unlisted && !f.draft && f.slug);
  const counts:Record<string,number>={};
  const result:Record<string,string>={};
  for(const f of records.sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')) ||
    Number(a.specimen)-Number(b.specimen) || a.slug.localeCompare(b.slug))){
    const key=f.museum_hall+'/'+(f.category||'');
    counts[key]=(counts[key]||0)+1;
    result[f.slug]=String(counts[key]).padStart(3,'0');
  }
  return result;
}
const ranks=buildNumbers();
type PublicSearchPage = {id: string; href: string};

async function writeSearchIndex(outDir: string, pages: PublicSearchPage[]) {
  const index = await Promise.all(pages.map(async ({id, href}) => {
    const html = await readFile(join(outDir, stripSlashes(href), 'index.html'), 'utf8');
    const document = loadHTML(html);
    const article = document('article .theme-doc-markdown');
    article.find('.writing-date,.album-date,.article-word-count,script,style,svg,button,.hash-link').remove();
    article.find('a').filter((_, link) => document(link).text().trimStart().startsWith('← 返回')).remove();
    article.find('p,h1,h2,h3,h4,h5,h6,li,td,th,figcaption,blockquote,pre,br').after(' ');
    return [id, article.text().replace(/\s+/g, ' ').trim()] as const;
  }));
  await writeFile(join(outDir, 'collection-search.json'), JSON.stringify(Object.fromEntries(index)));
}

function stripSlashes(path: string) {
  return path.replace(/^\/+|\/+$/g, '');
}

function museumCollections(): Plugin {
  const numbers: Record<string, number> = {};
  let searchPages: PublicSearchPage[] = [];
  const entries: {path:string; title:string; slug:string; hall:string; category:string; number:string; date:string}[] = [];
  return {
    name: 'museum-collections',
    async postBuild({outDir}) {
      await writeFile(join(outDir, 'admin', 'catalog.json'), JSON.stringify({
        sha: process.env.GITHUB_SHA, numbers, categories, entries, labels,
      }));
      await writeSearchIndex(outDir, searchPages);
    },
    allContentLoaded({allContent, actions}) {
      const docs = Object.values(allContent['docusaurus-plugin-content-docs'] || {})
        .flatMap(content => (content as LoadedContent).loadedVersions.flatMap(version => version.docs))
        .filter(doc => !doc.unlisted);
      searchPages = docs.map(doc => ({id: doc.id, href: doc.permalink}));
      for (const {frontMatter: f, title, source, slug} of docs) {
        entries.push({
          path:source.replace(/^@site\//,''), title, slug:slug.replace(/^\//,''),
          hall:String(f.museum_hall), category:String(f.category || ''),
          number:ranks[String(f.slug)] || String(f.specimen), date:String(f.date || ''),
        });
        const key = f.museum_hall + '/' + (f.category || '');
        numbers[key] = Math.max(numbers[key] || 0, Number(ranks[String(f.slug)] || f.specimen) || 0);
      }
      actions.setGlobalData(docs.map(doc => ({
        id: doc.id,
        title: doc.title,
        description: doc.description,
        href: doc.permalink,
        hall: String(doc.frontMatter.museum_hall || ''),
        category: String(doc.frontMatter.category || ''),
        specimen: ranks[String(doc.frontMatter.slug)] || String(doc.frontMatter.specimen || '—'),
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
  stylesheets: ['/fonts/huiwen-mincho.css'],
  presets: [['classic', {
    docs: {
      path: 'content',
      beforeDefaultRemarkPlugins: [articleHeadings, readingPhotos],
      remarkPlugins: [[remarkWordCount, {labels,ranks}], datedFootnotes],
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
