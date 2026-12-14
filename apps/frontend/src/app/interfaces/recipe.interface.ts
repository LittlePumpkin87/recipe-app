import { Language, Unit } from './../../../../api/src/generated/prisma/enums';

export interface Recipe {
  id: string;
  title: string;
  servings: number | null;
  prepMinutes: number | null;
  totalMinutes: number | null;
}

export interface RecipeDetail extends Recipe {
  description: string | null;
  instructions: string;
  language: Language;
  ingredients: RecipeIngredient[];
}

export interface RecipeIngredient {
  ingredientId: string;
  nameEn: string | null;
  nameDe: string | null;
  nameEnPlural: string | null;
  nameDePlural: string | null;
  amount: number | null;
  unit: Unit | null;
  note: string | null;
  groupLabel: string | null;
  position: number;
}
