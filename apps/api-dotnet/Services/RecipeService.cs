using Microsoft.EntityFrameworkCore;
using RecipeApi.Data;
using RecipeApi.Dtos;
using RecipeApi.Exceptions;
using RecipeApi.Models;
using RecipeApi.Utility;

namespace RecipeApi.Services;

/// <summary>
/// Business logic and database queries for recipes.
/// </summary>
public class RecipeService(RecipeDbContext recipeDb)
{
    private readonly RecipeDbContext _db = recipeDb;

    public async Task<IReadOnlyList<RecipeListItemDto>> GetAllAsync(string? search)
    {
        var searchTerm = search?.Trim();
        IQueryable<Recipe> query = _db.Recipes;
        if (!string.IsNullOrEmpty(searchTerm))
        {
            query = query.Where(recipe => EF.Functions.ILike(recipe.Title, $"%{searchTerm}%"));
        }
        return await query
            .OrderBy(recipe => recipe.Title)
            .Select(recipe => new RecipeListItemDto(
                recipe.Id,
                recipe.Title,
                recipe.Servings,
                recipe.PrepMinutes,
                recipe.TotalMinutes
            )).ToListAsync();
    }


    public async Task<RecipeDetailDto?> GetByIdAsync(Guid id)
    {
        return await _db.Recipes
            .Where(recipe => recipe.Id == id)
            .Select(recipe => new RecipeDetailDto(
                recipe.Id,
                recipe.Title,
                recipe.Servings,
                recipe.PrepMinutes,
                recipe.TotalMinutes,
                recipe.Description,
                recipe.Instructions,
                recipe.Language,
                recipe.RecipeIngredients
                        .OrderBy(recipeIngredient => recipeIngredient.Position)
                        .Select(recipeIngredient => new RecipeIngredientDto(
                            recipeIngredient.IngredientId,
                            recipeIngredient.Ingredient.NameDe,
                            recipeIngredient.Ingredient.NameEn,
                            recipeIngredient.Ingredient.NameEnPlural,
                            recipeIngredient.Ingredient.NameDePlural,
                            recipeIngredient.Amount,
                            recipeIngredient.Unit,
                            recipeIngredient.Note,
                            recipeIngredient.GroupLabel,
                            recipeIngredient.Position))
                    .ToList()))
            .FirstOrDefaultAsync();
    }

    /// <summary>
    /// Finds or creates an ingredient per line, keyed by its normalised name.
    /// </summary>
    private async Task<Dictionary<string, Ingredient>> ResolveIngredientsAsync(
    IReadOnlyList<CreateRecipeIngredientDto> ingredientLines, Language language)
    {
        var normalizedNames = ingredientLines
        .Select(ingredientLine => IngredientName.Normalize(ingredientLine.Name!))
        .Distinct()
        .ToList();

        var ingredientsByName = await _db.IngredientAliases
       .Where(ingredientAlias => ingredientAlias.Language == language
           && normalizedNames.Contains(ingredientAlias.Alias))
       .Include(ingredientAlias => ingredientAlias.Ingredient)
       .ToDictionaryAsync(
           ingredientAlias => ingredientAlias.Alias,
           ingredientAlias => ingredientAlias.Ingredient);

        foreach (var ingredientLine in ingredientLines)
        {
            var normalizedName = IngredientName.Normalize(ingredientLine.Name!);
            ingredientsByName.TryGetValue(normalizedName, out var aliasIngredient);
            ingredientsByName[normalizedName] = await IngredientForLineAsync(
                ingredientLine, normalizedName, language, aliasIngredient);
        }
        return ingredientsByName;
    }

    /// <summary>
    /// Picks the ingredient for one line. A chosen <c>IngredientId</c> must match an existing
    /// alias (409) or gets the name as a new alias (400 if the id is unknown); without one, an
    /// unknown name becomes a new ingredient together with its first alias.
    /// </summary>
    private async Task<Ingredient> IngredientForLineAsync(
        CreateRecipeIngredientDto ingredientLine,
        string normalizedName,
        Language language,
        Ingredient? aliasIngredient)
    {
        if (aliasIngredient is not null)
        {
            if (ingredientLine.IngredientId is Guid chosenId && chosenId != aliasIngredient.Id)
            {
                throw new ApiException(
                    StatusCodes.Status409Conflict,
                    $"\"{ingredientLine.Name}\" already belongs to another ingredient");
            }
            return aliasIngredient;
        }

        if (ingredientLine.IngredientId is Guid chosenIngredientId)
        {
            var chosenIngredient = await _db.Ingredients.FindAsync(chosenIngredientId)
                ?? throw new ApiException(
                    StatusCodes.Status400BadRequest,
                    $"No ingredient found with id {chosenIngredientId}");

            chosenIngredient.IngredientAliases.Add(new IngredientAlias
            {
                Alias = normalizedName,
                Language = language,
            });
            return chosenIngredient;
        }

        var ingredient = new Ingredient
        {
            NameDe = language == Language.De ? ingredientLine.Name! : null,
            NameEn = language == Language.En ? ingredientLine.Name! : null,
            NameNormalized = normalizedName,
            Language = language,
        };
        ingredient.IngredientAliases.Add(new IngredientAlias
        {
            Alias = normalizedName,
            Language = language,
        });
        _db.Ingredients.Add(ingredient);
        return ingredient;
    }
    
    public async Task<RecipeDetailDto> CreateAsync(CreateRecipeDto dto)
    {
        await using var transaction = await _db.Database.BeginTransactionAsync();

        var ingredientsByName = await ResolveIngredientsAsync(dto.Ingredients, dto.Language!.Value);
        await _db.SaveChangesAsync();
        var recipe = new Recipe
        {
            Title = dto.Title!,
            Description = dto.Description,
            Instructions = dto.Instructions!,
            PrepMinutes = dto.PrepMinutes,
            TotalMinutes = dto.TotalMinutes,
            Language = dto.Language.Value,
        };
        if (dto.Servings is int servings)
        {
            recipe.Servings = servings;
        }

        for (var index = 0; index < dto.Ingredients.Count; index++)
        {
            var ingredientLine = dto.Ingredients[index];
            var ingredient = ingredientsByName[IngredientName.Normalize(ingredientLine.Name!)];

            recipe.RecipeIngredients.Add(new RecipeIngredient
            {
                Ingredient = ingredient,
                Note = ingredientLine.Note,
                Amount = ingredientLine.Amount,
                Unit = ingredientLine.Unit,
                GroupLabel = ingredientLine.GroupLabel,
                Position = index + 1,

            });
        }
        _db.Recipes.Add(recipe);
        await _db.SaveChangesAsync();

        await transaction.CommitAsync();

        return (await GetByIdAsync(recipe.Id))!;
    }

    public async Task<bool> DeleteAsync(Guid id)
    {
        var deleted = await _db.Recipes
        .Where(recipe => recipe.Id == id)
        .ExecuteDeleteAsync();

        return deleted == 1;
    }

    /// <summary>
    /// Applies only the fields the request carried.
    /// </summary>
    public async Task<RecipeDetailDto?> UpdateAsync(Guid id, UpdateRecipeDto dto)
    {
        var recipe = await _db.Recipes
        .FirstOrDefaultAsync(recipe => recipe.Id == id);
        if (recipe is null)
        {
            return null;
        }

        await using var transaction = await _db.Database.BeginTransactionAsync();

        if (dto.Title is not null)
        {
            recipe.Title = dto.Title;
        }

        if (dto.DescriptionGiven)
        {
            recipe.Description = dto.Description;
        }

        if (dto.Instructions is not null)
        {
            recipe.Instructions = dto.Instructions;
        }

        if (dto.TotalMinutesGiven)
        {
            recipe.TotalMinutes = dto.TotalMinutes;
        }

        if (dto.PrepMinutesGiven)
        {
            recipe.PrepMinutes = dto.PrepMinutes;
        }

        if (dto.Servings is not null)
        {
            recipe.Servings = (int)dto.Servings;
        }
        if (dto.Language is not null)
        {
            recipe.Language = dto.Language.Value;
        }
        if (dto.Ingredients is not null)
        {
            var ingredientsByName = await ResolveIngredientsAsync(dto.Ingredients, recipe.Language);
            await _db.SaveChangesAsync();

            await _db.RecipeIngredients
            .Where(recipeIngredient => recipeIngredient.RecipeId == id)
            .ExecuteDeleteAsync();

            for (var index = 0; index < dto.Ingredients.Count; index++)
            {
                var ingredientLine = dto.Ingredients[index];
                _db.RecipeIngredients.Add(new RecipeIngredient
                {
                    RecipeId = id,
                    IngredientId = ingredientsByName[IngredientName.Normalize(ingredientLine.Name!)].Id,
                    Position = index + 1,
                    Amount = ingredientLine.Amount,
                    Unit = ingredientLine.Unit,
                    Note = ingredientLine.Note,
                    GroupLabel = ingredientLine.GroupLabel
                });
            }
        }

        await _db.SaveChangesAsync();
        await transaction.CommitAsync();

        return await GetByIdAsync(id);
    }
}

