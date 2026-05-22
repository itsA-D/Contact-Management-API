import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QueryContactDto, SortOrder } from './dto/query-contact.dto';
import { Contact } from './entities/contact.entity';

export interface PaginatedContactsResult {
  data: Contact[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const SORT_BY_WHITELIST = [
  'firstName',
  'lastName',
  'email',
  'createdAt',
  'status',
] as const;

type SortableColumn = (typeof SORT_BY_WHITELIST)[number];

@Injectable()
export class ContactsRepository {
  constructor(
    @InjectRepository(Contact)
    private readonly contactRepo: Repository<Contact>,
  ) {}

  async findAllPaginated(query: QueryContactDto): Promise<PaginatedContactsResult> {
    const page = query.page;
    const limit = query.limit;
    const sortColumn = this.resolveSortColumn(query.sortBy);
    const sortOrder =
      query.sortOrder === SortOrder.ASC ? 'ASC' : ('DESC' as const);

    const qb = this.contactRepo.createQueryBuilder('contact');

    if (query.search) {
      qb.andWhere(
        '(contact.firstName ILIKE :search OR contact.lastName ILIKE :search OR contact.email ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }

    if (query.status) {
      qb.andWhere('contact.status = :status', { status: query.status });
    }

    const [data, total] = await qb
      .orderBy(sortColumn, sortOrder)
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data,
      total,
      page,
      limit,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    };
  }

  async findByEmailNotDeleted(email: string): Promise<Contact | null> {
    return this.contactRepo.findOne({ where: { email } });
  }

  async findById(id: number): Promise<Contact | null> {
    return this.contactRepo.findOne({ where: { id } });
  }

  async save(contact: Partial<Contact>): Promise<Contact> {
    return this.contactRepo.save(contact);
  }

  async softDelete(id: number): Promise<void> {
    await this.contactRepo.softDelete(id);
  }

  private resolveSortColumn(sortBy?: string): string {
    const column: SortableColumn = SORT_BY_WHITELIST.includes(
      sortBy as SortableColumn,
    )
      ? (sortBy as SortableColumn)
      : 'createdAt';
    return `contact.${column}`;
  }
}
