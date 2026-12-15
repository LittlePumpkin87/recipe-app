import { RecipeApiService } from '../../../services/recipe-api.service';
import { Component, inject, signal } from '@angular/core';

@Component({
  imports: [],
  selector: 'recipe-recipe-list-page',
  styleUrl: './recipe-list-page.scss',
  templateUrl: './recipe-list-page.html',
})
export class RecipeListPage {
  private readonly recipeApiService = inject(RecipeApiService);
  readonly search = signal('');
  readonly recipes = this.recipeApiService.getRecipes(this.search);
}
