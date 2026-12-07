import { Language, Unit } from '../../generated/prisma/client';

import { Transform } from 'class-transformer';
import {
    IsEnum,
    IsNotEmpty,
    IsOptional,
    IsString,
    MaxLength,
} from 'class-validator';

export interface IngredientDto {
    id: string;
    defaultUnit: Unit | null;
    nameEn: string | null;
    nameEnPlural: string | null;
    nameDe: string | null;
    nameDePlural: string | null;
}

/** The body of `POST /ingredients`. */
export class CreateIngredientDto {
    @Transform(({ value }) =>
        typeof value === 'string' ? value.trim() : value,
    )
    @IsString()
    @IsNotEmpty()
    @MaxLength(120)
    name: string;

    @IsOptional()
    @IsEnum(Unit)
    defaultUnit?: Unit;

    @IsEnum(Language)
    language: Language;

    /** The name in the other language: English when `language` is DE, German when it is EN. */
    @Transform(({ value }) =>
        typeof value === 'string' ? value.trim() : value,
    )
    @IsOptional()
    @IsNotEmpty()
    @IsString()
    @MaxLength(120)
    translation?: string;
}
