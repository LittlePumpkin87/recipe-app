import { Routes } from '@angular/router';
import { RecipeListPage } from './components/pages/recipe-list-page/recipe-list-page';

export const routes: Routes = [
  {
    path: 'recipes',
    component: RecipeListPage,
  },
];
