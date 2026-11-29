import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Role, Roles } from '@wb-lending/core';
import { ApprovalDto, RecommendationDto } from './review.dto';
import { ReviewService } from './review.service';

const uuid = new ParseUUIDPipe({ errorHttpStatusCode: 404 });

@ApiTags('review')
@ApiBearerAuth()
@Controller('applications/:id')
export class ReviewController {
  constructor(private readonly review: ReviewService) {}

  @Post('recommendation')
  @HttpCode(200)
  @Roles(Role.LOAN_OFFICER)
  recommend(@Param('id', uuid) id: string, @Body() dto: RecommendationDto, @CurrentUser() user: AuthUser) {
    return this.review.recommend(id, dto, user);
  }

  /** Authority and maker-checker are enforced in the service, not here (ADR-0001 R3). */
  @Post('approval')
  @HttpCode(200)
  @Roles(Role.APPROVER)
  act(@Param('id', uuid) id: string, @Body() dto: ApprovalDto, @CurrentUser() user: AuthUser) {
    return this.review.act(id, dto, user);
  }
}
