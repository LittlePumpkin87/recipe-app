import { httpResource } from '@angular/common/http';
import { Injectable, Signal } from '@angular/core';
import { Recipe, RecipeDetail } from '../interfaces/recipe.interface';

@Injectable({ providedIn: 'root' })
export class RecipeApiService {
  private readonly url = '/api/recipes';

  getRecipes(search: Signal<string>) {
    return httpResource<Recipe[]>(() => ({
      url: this.url,
      params: { search: search() },
    }));
  }

  getRecipe(id: Signal<string>) {
    return httpResource<RecipeDetail>(() => ({
      url: `${this.url}/${id()}`,
    }));
  }
}
