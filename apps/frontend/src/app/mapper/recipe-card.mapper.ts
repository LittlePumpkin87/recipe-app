import { Card } from 'pumpkin-library';
import { Recipe } from '../interfaces/recipe.interface';

export function toRecipeCard(recipe: Recipe): Card {
  const servingsLabel = recipe.servings === 1 ? 'Portion' : 'Portionen';

  return {
    headline: recipe.title,
    variant: 'full',
    subline: recipe.servings === null ? undefined : `${recipe.servings} ${servingsLabel}`,
    tags:
      recipe.totalMinutes === null
        ? []
        : [{ name: `${recipe.totalMinutes} Min.`, icon: { name: 'clock' } }],
    cta: { label: 'Rezept ansehen', href: `/rezepte/${recipe.id}`, type: 'internal' },
    image: { src: 'https://placehold.co/600x400', alt: '' },
  };
}
