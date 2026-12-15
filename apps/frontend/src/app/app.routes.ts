import { Routes } from '@angular/router';
import { RecipeListPage } from './components/pages/recipe-list-page/recipe-list-page';
import { Home } from './components/pages/home/home';

export const routes: Routes = [
  {
    path: 'rezepte',
    component: RecipeListPage,
  },
  {
    path: 'profil',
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
    component: Home,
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
