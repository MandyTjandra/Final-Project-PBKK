import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '../common/enums/role.enum.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateReviewDto } from './dto/create-review.dto.js';

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, recipeId: string, dto: CreateReviewDto) {
    const recipe = await this.prisma.brewRecipe.findUnique({
      where: { id: recipeId },
    });

    if (!recipe) {
      throw new NotFoundException(`Recipe with ID '${recipeId}' not found`);
    }

    const review = await this.prisma.review.create({
      data: {
        userId,
        recipeId,
        rating: dto.rating,
        comment: dto.comment,
      },
      include: {
        user: {
          select: { id: true, name: true, avatarUrl: true },
        },
      },
    });

    return review;
  }

  async findByRecipe(recipeId: string) {
    const recipe = await this.prisma.brewRecipe.findUnique({
      where: { id: recipeId },
    });

    if (!recipe) {
      throw new NotFoundException(`Recipe with ID '${recipeId}' not found`);
    }

    return this.prisma.review.findMany({
      where: { recipeId },
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: { id: true, name: true, avatarUrl: true },
        },
      },
    });
  }

  async remove(recipeId: string, reviewId: string, userId: string, userRole: string) {
    const review = await this.prisma.review.findFirst({
      where: { id: reviewId, recipeId },
    });

    if (!review) {
      throw new NotFoundException(`Review with ID '${reviewId}' not found`);
    }

    if (review.userId !== userId && userRole !== Role.ADMIN) {
      throw new ForbiddenException('You do not have permission to delete this review');
    }

    await this.prisma.review.delete({
      where: { id: reviewId },
    });

    return { message: 'Review deleted successfully' };
  }
}
