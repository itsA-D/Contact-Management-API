import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ContactsRepository } from './contacts.repository';
import { CreateContactDto } from './dto/create-contact.dto';
import { QueryContactDto } from './dto/query-contact.dto';
import { UpdateContactDto } from './dto/update-contact.dto';
import { Contact, ContactStatus } from './entities/contact.entity';

@Injectable()
export class ContactsService {
  constructor(private readonly contactsRepository: ContactsRepository) {}

  async create(dto: CreateContactDto): Promise<Contact> {
    const existing = await this.contactsRepository.findByEmailNotDeleted(
      dto.email,
    );
    if (existing) {
      throw new ConflictException('Email already exists');
    }

    return this.saveContact({
      firstName: dto.firstName,
      lastName: dto.lastName ?? null,
      email: dto.email,
      phoneNumber: dto.phoneNumber ?? null,
      companyName: dto.companyName ?? null,
      status: dto.status ?? ContactStatus.ACTIVE,
    });
  }

  async findAll(query: QueryContactDto) {
    return this.contactsRepository.findAllPaginated(query);
  }

  async findOne(id: number): Promise<Contact> {
    const contact = await this.contactsRepository.findById(id);
    if (!contact) {
      throw new NotFoundException(`Contact #${id} not found`);
    }
    return contact;
  }

  async update(id: number, dto: UpdateContactDto): Promise<Contact> {
    const contact = await this.findOne(id);

    if (dto.email !== undefined && dto.email !== contact.email) {
      const existing = await this.contactsRepository.findByEmailNotDeleted(
        dto.email,
      );
      if (existing && existing.id !== id) {
        throw new ConflictException('Email already exists');
      }
    }

    Object.assign(contact, dto);
    return this.saveContact(contact);
  }

  async remove(id: number): Promise<{ message: string }> {
    await this.findOne(id);
    await this.contactsRepository.softDelete(id);
    return { message: `Contact #${id} deleted` };
  }

  private async saveContact(contact: Partial<Contact> | Contact): Promise<Contact> {
    try {
      return await this.contactsRepository.save(contact);
    } catch (error: unknown) {
      if (this.isPostgresUniqueViolation(error)) {
        throw new ConflictException('Email already exists');
      }
      throw error;
    }
  }

  private isPostgresUniqueViolation(error: unknown): boolean {
    if (typeof error !== 'object' || error === null) {
      return false;
    }
    const err = error as { code?: string; driverError?: { code?: string } };
    return err.code === '23505' || err.driverError?.code === '23505';
  }
}
