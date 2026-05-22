import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ContactsRepository } from '../../src/contacts/contacts.repository';
import { ContactsService } from '../../src/contacts/contacts.service';
import { CreateContactDto } from '../../src/contacts/dto/create-contact.dto';
import { UpdateContactDto } from '../../src/contacts/dto/update-contact.dto';
import { Contact, ContactStatus } from '../../src/contacts/entities/contact.entity';

describe('ContactsService', () => {
  let service: ContactsService;

  const mockRepository: jest.Mocked<
    Pick<
      ContactsRepository,
      | 'findByEmailNotDeleted'
      | 'findById'
      | 'save'
      | 'softDelete'
      | 'findAllPaginated'
    >
  > = {
    findByEmailNotDeleted: jest.fn(),
    findById: jest.fn(),
    save: jest.fn(),
    softDelete: jest.fn(),
    findAllPaginated: jest.fn(),
  };

  const baseContact: Contact = {
    id: 1,
    firstName: 'Amit',
    lastName: 'Sharma',
    email: 'amit@example.com',
    phoneNumber: null,
    companyName: null,
    status: ContactStatus.ACTIVE,
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
    deletedAt: null,
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ContactsService,
        {
          provide: ContactsRepository,
          useValue: mockRepository,
        },
      ],
    }).compile();

    service = module.get<ContactsService>(ContactsService);
  });

  describe('create', () => {
    const dto: CreateContactDto = {
      firstName: 'Amit',
      lastName: 'Sharma',
      email: 'amit@example.com',
    };

    it('returns saved contact on success', async () => {
      mockRepository.findByEmailNotDeleted.mockResolvedValue(null);
      mockRepository.save.mockResolvedValue(baseContact);

      const result = await service.create(dto);

      expect(mockRepository.findByEmailNotDeleted).toHaveBeenCalledWith(
        dto.email,
      );
      expect(mockRepository.save).toHaveBeenCalledWith({
        firstName: dto.firstName,
        lastName: dto.lastName ?? null,
        email: dto.email,
        phoneNumber: null,
        companyName: null,
        status: ContactStatus.ACTIVE,
      });
      expect(result).toEqual(baseContact);
    });

    it('throws ConflictException when findByEmailNotDeleted returns a contact', async () => {
      mockRepository.findByEmailNotDeleted.mockResolvedValue(baseContact);

      await expect(service.create(dto)).rejects.toThrow(ConflictException);
      await expect(service.create(dto)).rejects.toThrow('Email already exists');
      expect(mockRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('throws NotFoundException when findById returns null', async () => {
      mockRepository.findById.mockResolvedValue(null);

      await expect(service.findOne(99)).rejects.toThrow(NotFoundException);
      await expect(service.findOne(99)).rejects.toThrow('Contact #99 not found');
    });
  });

  describe('update', () => {
    it('throws ConflictException when new email belongs to a different contact', async () => {
      const dto: UpdateContactDto = { email: 'taken@example.com' };
      const otherContact: Contact = {
        ...baseContact,
        id: 2,
        email: 'taken@example.com',
      };

      mockRepository.findById.mockResolvedValue(baseContact);
      mockRepository.findByEmailNotDeleted.mockResolvedValue(otherContact);

      await expect(service.update(1, dto)).rejects.toThrow(ConflictException);
      await expect(service.update(1, dto)).rejects.toThrow('Email already exists');
      expect(mockRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('throws NotFoundException if contact does not exist', async () => {
      mockRepository.findById.mockResolvedValue(null);

      await expect(service.remove(99)).rejects.toThrow(NotFoundException);
      expect(mockRepository.softDelete).not.toHaveBeenCalled();
    });

    it('calls softDelete with the correct id', async () => {
      mockRepository.findById.mockResolvedValue(baseContact);
      mockRepository.softDelete.mockResolvedValue(undefined);

      const result = await service.remove(1);

      expect(mockRepository.findById).toHaveBeenCalledWith(1);
      expect(mockRepository.softDelete).toHaveBeenCalledWith(1);
      expect(result).toEqual({ message: 'Contact #1 deleted' });
    });
  });
});
