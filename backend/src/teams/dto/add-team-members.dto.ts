import { Type } from 'class-transformer';
import { ArrayMinSize, ArrayUnique, IsArray, IsInt, Min } from 'class-validator';

export class AddTeamMembersDto {
  @IsArray({ message: 'userIds must be an array of user IDs' })
  @ArrayMinSize(1, { message: 'At least one user ID must be provided' })
  @ArrayUnique({ message: 'Duplicate user IDs are not allowed' })
  @Type(() => Number)
  @IsInt({ each: true, message: 'Each user ID must be a valid integer' })
  @Min(1, { each: true, message: 'Each user ID must be positive' })
  userIds!: number[];
}
