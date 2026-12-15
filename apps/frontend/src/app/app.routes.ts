import { Routes } from '@angular/router';
import { RecipeListPage } from './components/pages/recipe-list-page/recipe-list-page';

export const routes: Routes = [
  {
    path: 'rezepte',
    component: RecipeListPage,
  },
  {
    path: 'kochbuch',
    component: RecipeListPage,
  },
  {
    path: 'wochenplaner',
    component: RecipeListPage,
  },
  {
    path: 'einstellungen',
    component: RecipeListPage,
  },
    {
    path: 'einkaufsliste',
    component: RecipeListPage,
  },
  {
    path: '',
    component: RecipeListPage,
  },
  {
    path: 'impressum',
    component: RecipeListPage,
  },
  {
    path: 'datenschutz',
    component: RecipeListPage,
  },
];
