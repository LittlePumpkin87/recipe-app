import { CardsComponent } from 'pumpkin-library';
import { RecipeApiService } from '../../../services/recipe-api.service';
import { Component, computed, inject, signal } from '@angular/core';
import { toRecipeCard } from '../../../mapper/recipe-card.mapper';

@Component({
  imports: [CardsComponent],
  selector: 'recipe-recipe-list-page',
  styleUrl: './recipe-list-page.scss',
  templateUrl: './recipe-list-page.html',
})
export class RecipeListPage {
  private readonly recipeApiService = inject(RecipeApiService);
  readonly search = signal('');
  readonly recipes = this.recipeApiService.getRecipes(this.search);
  readonly cardItems = computed(() =>
    this.recipes.hasValue() ? this.recipes.value().map(toRecipeCard) : [],
  );
}
