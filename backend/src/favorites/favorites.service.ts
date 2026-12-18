import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class FavoritesService {
  constructor(private readonly prisma: PrismaService) {}

  async toggle(userId: string, recipeId: string) {
    const recipe = await this.prisma.brewRecipe.findUnique({
      where: { id: recipeId },
    });

    if (!recipe) {
      throw new NotFoundException(`Recipe with ID '${recipeId}' not found`);
    }

    const existing = await this.prisma.favorite.findUnique({
      where: {
        userId_recipeId: { userId, recipeId },
      },
    });

    if (existing) {
      await this.prisma.favorite.delete({
        where: { id: existing.id },
      });
    } else {
      await this.prisma.favorite.create({
        data: { userId, recipeId },
      });
    }

    const totalFavorites = await this.prisma.favorite.count({
      where: { recipeId },
    });

    return {
      favorited: !existing,
      totalFavorites,
    };
  }

  async findMyFavorites(userId: string) {
    const favorites = await this.prisma.favorite.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        recipe: {
          include: {
            user: {
              select: { id: true, name: true, avatarUrl: true },
            },
            coffeeBean: {
              select: { id: true, name: true, origin: true, roastLevel: true, imageUrl: true },
            },
            reviews: {
              select: { rating: true },
            },
            _count: {
              select: { pourSteps: true, reviews: true, favorites: true },
            },
          },
        },
      },
    });

    return favorites.map((fav) => {
      const { reviews, ...rest } = fav.recipe;
      const averageRating =
        reviews.length > 0
          ? Number((reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length).toFixed(1))
          : null;

      return {
        ...rest,
        averageRating,
        isFavorited: true,
      };
    });
  }
}
