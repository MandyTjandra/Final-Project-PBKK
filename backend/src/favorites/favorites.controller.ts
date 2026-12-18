import { Controller, Get, HttpCode, HttpStatus, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { FavoritesService } from './favorites.service.js';

@Controller()
export class FavoritesController {
  constructor(private readonly favoritesService: FavoritesService) {}

  @UseGuards(JwtAuthGuard)
  @Get('favorites')
  async findMyFavorites(@CurrentUser('id') userId: string) {
    return this.favoritesService.findMyFavorites(userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('recipes/:recipeId/favorite')
  @HttpCode(HttpStatus.OK)
  async toggle(
    @Param('recipeId') recipeId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.favoritesService.toggle(userId, recipeId);
  }
}
