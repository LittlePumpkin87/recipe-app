import { httpResource } from '@angular/common/http';
import { inject, Injectable, InjectionToken, Signal } from '@angular/core';
import { Recipe, RecipeDetail } from '../interfaces/recipe.interface';

export const API_URL = new InjectionToken<string>('API_URL', {
  providedIn: 'root',
  factory: () => '/api',
});

@Injectable({ providedIn: 'root' })
export class RecipeApiService {
  private readonly url = `${inject(API_URL)}/recipes`;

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
