import registry from '../data/categories.json' with {type: 'json'};
import labels from '../data/categoryLabels.json' with {type: 'json'};

export function categoryLabel(hall:string, id:string) {
  return (labels as Record<string,string>)[hall+'/'+id] || id;
}

export const hallCategories: Record<string, readonly string[]> = registry;

export function selectCategory<T extends {hall: string; category: string; specimen: string; date?: string}>(
  collections: readonly T[], hallId: string, requested: string | null,
) {
  const categories = [...(hallCategories[hallId] || [])];
  if (categories.length && collections.some(item => item.hall === hallId && !item.category)) categories.push('未分类');
  const category = requested && categories.includes(requested) ? requested : (categories[0] || '');
  const entries = collections.filter(item => item.hall === hallId && (!category || (item.category || '未分类') === category))
    .sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.specimen.localeCompare(b.specimen, 'zh-CN', {numeric: true}));
  return {categories, category, entries};
}
