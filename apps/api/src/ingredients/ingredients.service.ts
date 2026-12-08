import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateIngredientDto, IngredientDto } from './dto/ingredient.dto';
import { ingredientSelect, toIngredient } from './ingredient.mapper';
import { normalizeIngredientName } from '../common/normalize-name';
import { Prisma, Language } from '../generated/prisma/client';

/** Business logic and database queries for the central ingredient list. */
@Injectable()
export class IngredientsService {
    constructor(private readonly prisma: PrismaService) {}

    async findAll(search?: string): Promise<IngredientDto[]> {
        const normalizedSearch = normalizeIngredientName(search ?? '');
        const ingredients = await this.prisma.ingredient.findMany({
            where: {
                ingredientAlias: normalizedSearch
                    ? { some: { alias: { contains: normalizedSearch } } }
                    : undefined,
            },
            select: ingredientSelect,
            orderBy: [
                { recipeIngredients: { _count: 'desc' } },
                { nameNormalized: 'asc' },
                { language: 'asc' },
            ],
            take: 20,
        });
        return ingredients.map(toIngredient);
    }

    /**
     * Creates an ingredient with its name, and an optional translation, as aliases in one write.
     * A name or translation already taken in its language becomes a 409.
     */
    async create(dto: CreateIngredientDto): Promise<IngredientDto> {
        const normalizedName = normalizeIngredientName(dto.name);
        const translationLanguage =
            dto.language === Language.DE ? Language.EN : Language.DE;
        try {
            const ingredient = await this.prisma.ingredient.create({
                data: {
                    defaultUnit: dto.defaultUnit,
                    nameDe:
                        dto.language === Language.DE
                            ? dto.name
                            : dto.translation,
                    nameEn:
                        dto.language === Language.EN
                            ? dto.name
                            : dto.translation,
                    nameNormalized: normalizedName,
                    language: dto.language,
                    ingredientAlias: {
                        create: [
                            {
                                alias: normalizedName,
                                language: dto.language,
                            },
                            ...(dto.translation
                                ? [
                                      {
                                          alias: normalizeIngredientName(
                                              dto.translation,
                                          ),
                                          language: translationLanguage,
                                      },
                                  ]
                                : []),
                        ],
                    },
                },
                select: ingredientSelect,
            });
            return toIngredient(ingredient);
        } catch (error) {
            if (
                error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === 'P2002'
            ) {
                const names = dto.translation
                    ? `"${dto.name}" or "${dto.translation}"`
                    : `"${dto.name}"`;
                throw new ConflictException(
                    `An ingredient named ${names} already exists`,
                );
            }
            throw error;
        }
    }
}
