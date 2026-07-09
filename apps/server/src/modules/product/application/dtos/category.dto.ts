export interface CreateCategoryInputDTO {
  name: string;
  description?: string;
  parentId?: string;
}

export interface UpdateCategoryInputDTO {
  id: string;
  name?: string;
  description?: string;
  parentId?: string;
}

export interface CategoryResponseDTO {
  id: string;
  name: string;
  description?: string;
  parentId?: string;
}
