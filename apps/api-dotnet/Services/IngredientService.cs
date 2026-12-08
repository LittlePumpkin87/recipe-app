using Microsoft.EntityFrameworkCore;
using Npgsql;
using RecipeApi.Data;
using RecipeApi.Dtos;
using RecipeApi.Exceptions;
using RecipeApi.Models;
using RecipeApi.Utility;

namespace RecipeApi.Services;

/// <summary>
/// Business logic and database queries for the central ingredient list.
/// </summary>
public class IngredientService(RecipeDbContext recipeDb)
{
    private readonly RecipeDbContext _db = recipeDb;


    public async Task<IReadOnlyList<IngredientDto>> GetAllAsync(string? search)
    {
        var normalizedSearch = IngredientName.Normalize(search ?? string.Empty);
        IQueryable<Ingredient> query = _db.Ingredients;
        if (!string.IsNullOrEmpty(normalizedSearch))
        {
            query = query.Where(ingredient =>
            ingredient.IngredientAliases.Any(alias => EF.Functions.Like(alias.Alias, $"%{normalizedSearch}%")));

        }
        return await query
        .OrderByDescending(ingredient => ingredient.RecipeIngredients.Count)
        .ThenBy(ingredient => ingredient.NameNormalized)
        .ThenBy(ingredient => ingredient.Language)
        .Take(20)
        .Select(ingredient => new IngredientDto(
            ingredient.Id,
            ingredient.NameDe,
            ingredient.NameEn,
            ingredient.NameDePlural,
            ingredient.NameEnPlural,
            ingredient.DefaultUnit
        )).ToListAsync();
    }


    public async Task<IngredientDto> CreateAsync(CreateIngredientDto dto)
    {
        ArgumentNullException.ThrowIfNull(dto.Name);
        var normalizedName = IngredientName.Normalize(dto.Name);
        var language = dto.Language!.Value;
        var translationLanguage = dto.Language == Language.De ? Language.En : Language.De;
        var ingredient = new Ingredient
        {
            NameDe = dto.Language == Language.De ? dto.Name : dto.Translation,
            NameEn = dto.Language == Language.En ? dto.Name : dto.Translation,
            NameNormalized = IngredientName.Normalize(dto.Name),
            Language = language,
            DefaultUnit = dto.DefaultUnit,

        };
        ingredient.IngredientAliases.Add(new IngredientAlias
        {
            Alias = normalizedName,
            Language = language,
        });

        if (dto.Translation != null)
        {
            ingredient.IngredientAliases.Add(new IngredientAlias
            {
                Alias = IngredientName.Normalize(dto.Translation),
                Language = translationLanguage
            });
        }

        _db.Ingredients.Add(ingredient);

        try
        {
            await _db.SaveChangesAsync();
        }
        catch (DbUpdateException exception)
            when (exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            var names = dto.Translation is null
                ? $"\"{dto.Name}\""
                : $"\"{dto.Name}\" or \"{dto.Translation}\"";
            throw new ApiException(StatusCodes.Status409Conflict, $"An ingredient named {names} already exists", exception);
        }

        return new IngredientDto(
            ingredient.Id,
            ingredient.NameDe,
            ingredient.NameEn,
            ingredient.NameDePlural,
            ingredient.NameEnPlural,
            ingredient.DefaultUnit);
    }
}
