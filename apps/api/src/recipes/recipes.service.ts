import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
    recipeIngredientInclude,
    recipeListSelect,
    toRecipeDetail,
    toRecipeListItem,
} from './recipes.mapper';
import {
    RecipeListItemDto,
    RecipeDetailDto,
    CreateRecipeDto,
    CreateRecipeIngredientDto,
    UpdateRecipeDto,
    ImportRecipeInput,
} from './dto/recipe.dto';
import { normalizeIngredientName } from '../common/normalize-name';
import { Language, Prisma } from '../generated/prisma/client';

/** Business logic and database queries for recipes. */
@Injectable()
export class RecipesService {
    constructor(private readonly prisma: PrismaService) {}

    async findAll(search?: string): Promise<RecipeListItemDto[]> {
        const searchTerm = search?.trim();
        const recipes = await this.prisma.recipe.findMany({
            where: {
                title: searchTerm
                    ? { contains: searchTerm, mode: 'insensitive' }
                    : undefined,
            },
            select: recipeListSelect,
            orderBy: { title: 'asc' },
        });
        return recipes.map(toRecipeListItem);
    }

    async findOne(id: string): Promise<RecipeDetailDto> {
        const recipe = await this.prisma.recipe.findUnique({
            where: { id },
            include: recipeIngredientInclude,
        });

        if (recipe === null) {
            throw new NotFoundException(`No Recipe found with id ${id}`);
        }
        return toRecipeDetail(recipe);
    }

    /** Resolves every line once per normalized name. Returns the ids keyed by that name. */
    private async resolveIngredientIds(
        transactionClient: Prisma.TransactionClient,
        ingredientLines: CreateRecipeIngredientDto[],
        language: Language,
    ): Promise<Map<string, string>> {
        const ingredientIds = new Map<string, string>();

        for (const ingredientLine of ingredientLines) {
            const normalizedName = normalizeIngredientName(ingredientLine.name);
            if (ingredientIds.has(normalizedName)) {
                continue;
            }
            ingredientIds.set(
                normalizedName,
                await this.ingredientIdForLine(
                    transactionClient,
                    ingredientLine,
                    normalizedName,
                    language,
                ),
            );
        }
        return ingredientIds;
    }

    /**
     * Looks up the name as an alias in the recipe's language. A chosen `ingredientId` must match
     * an existing alias (409) or gets the name as a new alias (400 if the id is unknown); without
     * one, an unknown name becomes a new ingredient together with its first alias.
     */
    private async ingredientIdForLine(
        transactionClient: Prisma.TransactionClient,
        ingredientLine: CreateRecipeIngredientDto,
        normalizedName: string,
        language: Language,
    ): Promise<string> {
        const alias = await transactionClient.ingredientAlias.findUnique({
            where: { alias_language: { alias: normalizedName, language } },
        });

        // Allready exists
        if (alias !== null) {
            if (
                ingredientLine.ingredientId !== undefined &&
                alias.ingredientId !== ingredientLine.ingredientId
            ) {
                throw new ConflictException(
                    `"${ingredientLine.name}" already belongs to another ingredient`,
                );
            }
            return alias.ingredientId;
        }
        // non existent id
        if (ingredientLine.ingredientId !== undefined) {
            const chosenIngredient =
                await transactionClient.ingredient.findUnique({
                    where: { id: ingredientLine.ingredientId },
                    select: { id: true },
                });
            if (chosenIngredient === null) {
                throw new BadRequestException(
                    `No ingredient found with id ${ingredientLine.ingredientId}`,
                );
            }
            // Create new ingredient
            await transactionClient.ingredientAlias.create({
                data: {
                    alias: normalizedName,
                    language,
                    ingredientId: ingredientLine.ingredientId,
                },
            });
            return ingredientLine.ingredientId;
        }

        const ingredient = await transactionClient.ingredient.create({
            data: {
                ...(language === Language.DE
                    ? { nameDe: ingredientLine.name }
                    : {}),
                ...(language === Language.EN
                    ? { nameEn: ingredientLine.name }
                    : {}),
                nameNormalized: normalizedName,
                language,
                ingredientAlias: {
                    create: { alias: normalizedName, language },
                },
            },
        });
        return ingredient.id;
    }

    /** Builds the `data` for a recipe insert. */
    private buildRecipeCreateData(
        dto: Omit<CreateRecipeDto, 'servings'> & { servings?: number | null },
        ingredientIds: Map<string, string>,
    ): Prisma.RecipeCreateInput {
        return {
            title: dto.title,
            description: dto.description,
            instructions: dto.instructions,
            servings: dto.servings,
            prepMinutes: dto.prepMinutes,
            totalMinutes: dto.totalMinutes,
            language: dto.language,
            recipeIngredients: {
                create: dto.ingredients.map((ingredientLine, index) => ({
                    ingredientId: ingredientIds.get(
                        normalizeIngredientName(ingredientLine.name),
                    )!,
                    position: index + 1,
                    amount: ingredientLine.amount,
                    groupLabel: ingredientLine.groupLabel,
                    unit: ingredientLine.unit,
                    note: ingredientLine.note,
                })),
            },
        };
    }

    /** Creates a recipe with its ingredient list in one transaction. */
    async create(dto: CreateRecipeDto): Promise<RecipeDetailDto> {
        const recipe = await this.prisma.$transaction(
            async (transactionClient) => {
                const ingredientIds = await this.resolveIngredientIds(
                    transactionClient,
                    dto.ingredients,
                    dto.language,
                );
                return transactionClient.recipe.create({
                    data: this.buildRecipeCreateData(dto, ingredientIds),
                    include: recipeIngredientInclude,
                });
            },
        );

        return toRecipeDetail(recipe);
    }

    /**
     * Writes one recipe from the bulk import and returns its id. Every line name must be a key
     * of `aliasIds`; the adapter has checked that, so no ingredient is created here.
     */
    async importRecipe(
        input: ImportRecipeInput,
        aliasIds: Map<string, string>,
    ): Promise<string> {
        const recipe = await this.prisma.recipe.create({
            data: {
                ...this.buildRecipeCreateData(input, aliasIds),
                sourceName: input.sourceName,
                externalId: input.externalId,
                sourceUrl: input.sourceUrl,
            },
            select: { id: true },
        });

        return recipe.id;
    }

    /** Updates the given fields; a present `ingredients` replaces the whole list. */
    async update(id: string, dto: UpdateRecipeDto): Promise<RecipeDetailDto> {
        try {
            const recipe = await this.prisma.$transaction(
                async (transactionClient) => {
                    const updatedRecipe = await transactionClient.recipe.update(
                        {
                            where: { id },
                            data: {
                                title: dto.title,
                                description: dto.description,
                                servings: dto.servings,
                                totalMinutes: dto.totalMinutes,
                                instructions: dto.instructions,
                                prepMinutes: dto.prepMinutes,
                                language: dto.language,
                            },
                        },
                    );
                    if (dto.ingredients !== undefined) {
                        const ingredientIds = await this.resolveIngredientIds(
                            transactionClient,
                            dto.ingredients,
                            updatedRecipe.language,
                        );
                        await transactionClient.recipeIngredient.deleteMany({
                            where: { recipeId: id },
                        });
                        await transactionClient.recipeIngredient.createMany({
                            data: dto.ingredients.map(
                                (ingredientLine, index) => ({
                                    recipeId: id,
                                    ingredientId: ingredientIds.get(
                                        normalizeIngredientName(
                                            ingredientLine.name,
                                        ),
                                    )!,
                                    position: index + 1,
                                    note: ingredientLine.note,
                                    amount: ingredientLine.amount,
                                    unit: ingredientLine.unit,
                                    groupLabel: ingredientLine.groupLabel,
                                }),
                            ),
                        });
                    }
                    return transactionClient.recipe.findUniqueOrThrow({
                        where: { id },
                        include: recipeIngredientInclude,
                    });
                },
            );
            return toRecipeDetail(recipe);
        } catch (error) {
            if (
                error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === 'P2025'
            ) {
                throw new NotFoundException(`No Recipe found with id ${id}`);
            }
            throw error;
        }
    }

    /** Deletes a recipe together with its ingredient lines. */
    async remove(id: string): Promise<void> {
        try {
            await this.prisma.recipe.delete({ where: { id } });
        } catch (error) {
            if (
                error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === 'P2025'
            ) {
                throw new NotFoundException(`No recipe found with id ${id}`);
            }
            throw error;
        }
    }
}
