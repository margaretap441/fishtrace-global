use anchor_lang::prelude::*;

declare_id!("3kPkd4jA3nUZNzoLKH798AzM2DxFh1fN3Fb4hXWqKgEw");

pub const CONFIG_SPACE: usize = 8 + 32 + 4 + (16 * 32) + 1;
pub const BATCH_SPACE: usize = 8 + 32 + 36 + 32 + 32 + 1 + 32 + 8 + 8 + 1 + 64;
pub const ORDER_SPACE: usize = 8 + 36 + 32 + 32 + 32 + 1 + 8 + 1 + 64;
pub const SHIPMENT_SPACE: usize = 8 + 36 + 32 + 32 + 1 + 1 + 4 + (8 * 32) + 8 + 8 + 1 + 64;
pub const DOCUMENT_SPACE: usize = 8 + 32 + 32 + 36 + 36 + 8 + 1 + 64;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug)]
pub enum BatchState {
    Registered,
    Verified,
    RevisionRequired,
    Rejected,
    Expired,
    ReadyForListing,
    Listed,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug)]
pub enum ShipmentState {
    Created,
    AwaitingDocuments,
    ExportReady,
    CustomsProcessing,
    Shipped,
    InTransit,
    Arrived,
    CustomsInspection,
    Delivered,
    Disputed,
    Cancelled,
}

#[account]
pub struct Config {
    pub authority: Pubkey,
    pub verifiers: Vec<Pubkey>,
    pub bump: u8,
}

#[account]
pub struct BatchRecord {
    pub authority: Pubkey,
    pub batch_id: String,
    pub metadata_hash: [u8; 32],
    pub document_hash: [u8; 32],
    pub status: BatchState,
    pub verifier: Pubkey,
    pub created_at: i64,
    pub updated_at: i64,
    pub bump: u8,
}

#[account]
pub struct OrderRecord {
    pub importer: Pubkey,
    pub order_id: String,
    pub batch: Pubkey,
    pub reference_hash: [u8; 32],
    pub status: u8,
    pub created_at: i64,
    pub bump: u8,
}

#[account]
pub struct ShipmentRecord {
    pub authority: Pubkey,
    pub shipment_id: String,
    pub order: Pubkey,
    pub reference_hash: [u8; 32],
    pub status: ShipmentState,
    pub batch_count: u8,
    pub batches: Vec<Pubkey>,
    pub created_at: i64,
    pub updated_at: i64,
    pub bump: u8,
}

#[account]
pub struct DocumentRecord {
    pub owner: Pubkey,
    pub document_hash: [u8; 32],
    pub batch_id: String,
    pub doc_type: String,
    pub created_at: i64,
    pub bump: u8,
}

#[event]
pub struct ProgramInitialized {
    pub authority: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct VerifierUpdated {
    pub authority: Pubkey,
    pub verifier: Pubkey,
    pub added: bool,
    pub timestamp: i64,
}

#[event]
pub struct BatchRegistered {
    pub batch_id: String,
    pub authority: Pubkey,
    pub metadata_hash: [u8; 32],
    pub document_hash: [u8; 32],
    pub timestamp: i64,
}

#[event]
pub struct BatchVerified {
    pub batch_id: String,
    pub verifier: Pubkey,
    pub evidence_hash: [u8; 32],
    pub timestamp: i64,
}

#[event]
pub struct BatchStatusUpdated {
    pub batch_id: String,
    pub from: u8,
    pub to: u8,
    pub actor: Pubkey,
    pub note_hash: [u8; 32],
    pub timestamp: i64,
}

#[event]
pub struct BatchListed {
    pub batch_id: String,
    pub authority: Pubkey,
    pub listing_hash: [u8; 32],
    pub timestamp: i64,
}

#[event]
pub struct OrderReferenceCreated {
    pub order_id: String,
    pub importer: Pubkey,
    pub batch_id: String,
    pub reference_hash: [u8; 32],
    pub timestamp: i64,
}

#[event]
pub struct ShipmentReferenceCreated {
    pub shipment_id: String,
    pub order_id: String,
    pub authority: Pubkey,
    pub batch_count: u8,
    pub reference_hash: [u8; 32],
    pub timestamp: i64,
}

#[event]
pub struct ShipmentStatusRecorded {
    pub shipment_id: String,
    pub from: u8,
    pub to: u8,
    pub actor: Pubkey,
    pub note_hash: [u8; 32],
    pub timestamp: i64,
}

#[event]
pub struct DeliveryConfirmed {
    pub shipment_id: String,
    pub importer: Pubkey,
    pub delivery_hash: [u8; 32],
    pub timestamp: i64,
}

#[event]
pub struct DocumentHashRecorded {
    pub document_hash: [u8; 32],
    pub batch_id: String,
    pub doc_type: String,
    pub owner: Pubkey,
    pub timestamp: i64,
}

#[error_code]
pub enum ErrorCode {
    #[msg("Unauthorized")]
    Unauthorized,
    #[msg("Invalid batch status")]
    InvalidBatchStatus,
    #[msg("Invalid shipment status")]
    InvalidShipmentStatus,
    #[msg("Invalid batch reference")]
    InvalidBatchReference,
    #[msg("Too many batch references")]
    TooManyBatchReferences,
    #[msg("Batch id too long")]
    BatchIdTooLong,
    #[msg("Order id too long")]
    OrderIdTooLong,
    #[msg("Shipment id too long")]
    ShipmentIdTooLong,
    #[msg("Verifier already registered")]
    VerifierAlreadyRegistered,
    #[msg("Verifier not registered")]
    VerifierNotRegistered,
    #[msg("Cannot remove platform authority")]
    CannotRemoveAuthority,
}

fn is_verifier(config: &Config, key: &Pubkey) -> bool {
    config.verifiers.iter().any(|v| v == key)
}

fn check_id_len(id: &str, max: usize) -> Result<()> {
    require!(id.len() > 0 && id.len() <= max, ErrorCode::BatchIdTooLong);
    Ok(())
}

#[program]
pub mod fishtrace {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>) -> Result<()> {
        let config = &mut ctx.accounts.config;
        config.authority = ctx.accounts.authority.key();
        config.verifiers = vec![ctx.accounts.authority.key()];
        config.bump = ctx.bumps.config;
        emit!(ProgramInitialized {
            authority: config.authority,
            timestamp: Clock::get()?.unix_timestamp,
        });
        Ok(())
    }

    pub fn add_verifier(ctx: Context<ManageVerifier>, verifier: Pubkey) -> Result<()> {
        let config = &mut ctx.accounts.config;
        require!(config.authority == ctx.accounts.authority.key(), ErrorCode::Unauthorized);
        require!(config.verifiers.len() < 16, ErrorCode::VerifierAlreadyRegistered);
        require!(!is_verifier(config, &verifier), ErrorCode::VerifierAlreadyRegistered);
        config.verifiers.push(verifier);
        emit!(VerifierUpdated {
            authority: config.authority,
            verifier,
            added: true,
            timestamp: Clock::get()?.unix_timestamp,
        });
        Ok(())
    }

    pub fn remove_verifier(ctx: Context<ManageVerifier>, verifier: Pubkey) -> Result<()> {
        let config = &mut ctx.accounts.config;
        require!(config.authority == ctx.accounts.authority.key(), ErrorCode::Unauthorized);
        require!(verifier != config.authority, ErrorCode::CannotRemoveAuthority);
        let before = config.verifiers.len();
        config.verifiers.retain(|v| v != &verifier);
        require!(config.verifiers.len() < before, ErrorCode::VerifierNotRegistered);
        emit!(VerifierUpdated {
            authority: config.authority,
            verifier,
            added: false,
            timestamp: Clock::get()?.unix_timestamp,
        });
        Ok(())
    }

    pub fn register_batch(
        ctx: Context<RegisterBatch>,
        batch_id: String,
        metadata_hash: [u8; 32],
        document_hash: [u8; 32],
    ) -> Result<()> {
        check_id_len(&batch_id, 32)?;
        let batch = &mut ctx.accounts.batch;
        batch.authority = ctx.accounts.authority.key();
        batch.batch_id = batch_id.clone();
        batch.metadata_hash = metadata_hash;
        batch.document_hash = document_hash;
        batch.status = BatchState::Registered;
        batch.verifier = Pubkey::default();
        batch.created_at = Clock::get()?.unix_timestamp;
        batch.updated_at = batch.created_at;
        batch.bump = ctx.bumps.batch;
        emit!(BatchRegistered {
            batch_id,
            authority: batch.authority,
            metadata_hash,
            document_hash,
            timestamp: batch.created_at,
        });
        Ok(())
    }

    pub fn verify_batch(ctx: Context<VerifyBatch>, evidence_hash: [u8; 32]) -> Result<()> {
        let config = &ctx.accounts.config;
        require!(is_verifier(config, &ctx.accounts.verifier.key()), ErrorCode::Unauthorized);
        let batch = &mut ctx.accounts.batch;
        require!(
            batch.status == BatchState::Registered || batch.status == BatchState::RevisionRequired,
            ErrorCode::InvalidBatchStatus
        );
        let from = batch.status as u8;
        batch.status = BatchState::Verified;
        batch.verifier = ctx.accounts.verifier.key();
        batch.document_hash = evidence_hash;
        batch.updated_at = Clock::get()?.unix_timestamp;
        emit!(BatchVerified {
            batch_id: batch.batch_id.clone(),
            verifier: batch.verifier,
            evidence_hash,
            timestamp: batch.updated_at,
        });
        emit!(BatchStatusUpdated {
            batch_id: batch.batch_id.clone(),
            from,
            to: batch.status as u8,
            actor: ctx.accounts.verifier.key(),
            note_hash: evidence_hash,
            timestamp: batch.updated_at,
        });
        Ok(())
    }

    pub fn update_batch_status(
        ctx: Context<UpdateBatchStatus>,
        new_status: BatchState,
        note_hash: [u8; 32],
    ) -> Result<()> {
        let config = &ctx.accounts.config;
        let actor = ctx.accounts.actor.key();
        let allowed = actor == ctx.accounts.batch.authority || is_verifier(config, &actor);
        require!(allowed, ErrorCode::Unauthorized);
        let batch = &mut ctx.accounts.batch;
        require!(
            new_status != BatchState::Registered && new_status != BatchState::Verified,
            ErrorCode::InvalidBatchStatus
        );
        let from = batch.status as u8;
        batch.status = new_status;
        batch.updated_at = Clock::get()?.unix_timestamp;
        emit!(BatchStatusUpdated {
            batch_id: batch.batch_id.clone(),
            from,
            to: new_status as u8,
            actor,
            note_hash,
            timestamp: batch.updated_at,
        });
        Ok(())
    }

    pub fn list_batch(ctx: Context<ListBatch>, listing_hash: [u8; 32]) -> Result<()> {
        let batch = &mut ctx.accounts.batch;
        require!(batch.authority == ctx.accounts.authority.key(), ErrorCode::Unauthorized);
        require!(
            batch.status == BatchState::Verified || batch.status == BatchState::ReadyForListing,
            ErrorCode::InvalidBatchStatus
        );
        let from = batch.status as u8;
        batch.status = BatchState::Listed;
        batch.updated_at = Clock::get()?.unix_timestamp;
        emit!(BatchListed {
            batch_id: batch.batch_id.clone(),
            authority: batch.authority,
            listing_hash,
            timestamp: batch.updated_at,
        });
        emit!(BatchStatusUpdated {
            batch_id: batch.batch_id.clone(),
            from,
            to: batch.status as u8,
            actor: batch.authority,
            note_hash: listing_hash,
            timestamp: batch.updated_at,
        });
        Ok(())
    }

    pub fn create_order_reference(
        ctx: Context<CreateOrderReference>,
        order_id: String,
        batch_id: String,
        reference_hash: [u8; 32],
    ) -> Result<()> {
        check_id_len(&order_id, 32)?;
        check_id_len(&batch_id, 32)?;
        require!(ctx.accounts.batch.status == BatchState::Listed, ErrorCode::InvalidBatchStatus);
        let order = &mut ctx.accounts.order;
        order.importer = ctx.accounts.importer.key();
        order.order_id = order_id.clone();
        order.batch = ctx.accounts.batch.key();
        order.reference_hash = reference_hash;
        order.status = 0;
        order.created_at = Clock::get()?.unix_timestamp;
        order.bump = ctx.bumps.order;
        emit!(OrderReferenceCreated {
            order_id,
            importer: order.importer,
            batch_id,
            reference_hash,
            timestamp: order.created_at,
        });
        Ok(())
    }

    pub fn create_shipment_reference(
        ctx: Context<CreateShipmentReference>,
        shipment_id: String,
        order_id: String,
        reference_hash: [u8; 32],
        batch_ids: Vec<String>,
    ) -> Result<()> {
        check_id_len(&shipment_id, 32)?;
        check_id_len(&order_id, 32)?;
        require!(batch_ids.len() <= 8, ErrorCode::TooManyBatchReferences);
        require!(batch_ids.len() == ctx.remaining_accounts.len(), ErrorCode::InvalidBatchReference);
        let mut batches: Vec<Pubkey> = Vec::with_capacity(batch_ids.len());
        for (id, account) in batch_ids.iter().zip(ctx.remaining_accounts.iter()) {
            let expected = Pubkey::find_program_address(&[b"batch", id.as_bytes()], ctx.program_id).0;
            require!(account.key() == expected, ErrorCode::InvalidBatchReference);
            require!(account.owner == ctx.program_id, ErrorCode::InvalidBatchReference);
            batches.push(account.key());
        }
        let shipment = &mut ctx.accounts.shipment;
        require!(shipment.authority == ctx.accounts.authority.key() || shipment.authority == Pubkey::default(), ErrorCode::Unauthorized);
        shipment.authority = ctx.accounts.authority.key();
        shipment.shipment_id = shipment_id.clone();
        shipment.order = ctx.accounts.order.key();
        shipment.reference_hash = reference_hash;
        shipment.status = ShipmentState::Created;
        shipment.batch_count = batches.len() as u8;
        shipment.batches = batches;
        shipment.created_at = Clock::get()?.unix_timestamp;
        shipment.updated_at = shipment.created_at;
        shipment.bump = ctx.bumps.shipment;
        emit!(ShipmentReferenceCreated {
            shipment_id,
            order_id,
            authority: shipment.authority,
            batch_count: shipment.batch_count,
            reference_hash,
            timestamp: shipment.created_at,
        });
        Ok(())
    }

    pub fn record_shipment_status(
        ctx: Context<RecordShipmentStatus>,
        status: ShipmentState,
        note_hash: [u8; 32],
    ) -> Result<()> {
        let config = &ctx.accounts.config;
        let actor = ctx.accounts.actor.key();
        let allowed = ctx.accounts.shipment.authority == actor || is_verifier(config, &actor);
        require!(allowed, ErrorCode::Unauthorized);
        let shipment = &mut ctx.accounts.shipment;
        let from = shipment.status as u8;
        require!(from != ShipmentState::Delivered as u8 || status == ShipmentState::Disputed, ErrorCode::InvalidShipmentStatus);
        shipment.status = status;
        shipment.updated_at = Clock::get()?.unix_timestamp;
        emit!(ShipmentStatusRecorded {
            shipment_id: shipment.shipment_id.clone(),
            from,
            to: status as u8,
            actor,
            note_hash,
            timestamp: shipment.updated_at,
        });
        Ok(())
    }

    pub fn confirm_delivery(ctx: Context<ConfirmDelivery>, delivery_hash: [u8; 32]) -> Result<()> {
        require!(ctx.accounts.order.importer == ctx.accounts.importer.key(), ErrorCode::Unauthorized);
        require!(ctx.accounts.order.key() == ctx.accounts.shipment.order, ErrorCode::InvalidBatchReference);
        let shipment = &mut ctx.accounts.shipment;
        require!(shipment.status != ShipmentState::Delivered, ErrorCode::InvalidShipmentStatus);
        let from = shipment.status as u8;
        shipment.status = ShipmentState::Delivered;
        shipment.updated_at = Clock::get()?.unix_timestamp;
        emit!(ShipmentStatusRecorded {
            shipment_id: shipment.shipment_id.clone(),
            from,
            to: ShipmentState::Delivered as u8,
            actor: ctx.accounts.importer.key(),
            note_hash: delivery_hash,
            timestamp: shipment.updated_at,
        });
        emit!(DeliveryConfirmed {
            shipment_id: shipment.shipment_id.clone(),
            importer: ctx.accounts.importer.key(),
            delivery_hash,
            timestamp: shipment.updated_at,
        });
        Ok(())
    }

    pub fn record_document_hash(
        ctx: Context<RecordDocumentHash>,
        document_hash: [u8; 32],
        batch_id: String,
        doc_type: String,
    ) -> Result<()> {
        require!(batch_id.len() <= 32, ErrorCode::BatchIdTooLong);
        require!(doc_type.len() > 0 && doc_type.len() <= 36, ErrorCode::BatchIdTooLong);
        let doc = &mut ctx.accounts.document;
        doc.owner = ctx.accounts.owner.key();
        doc.document_hash = document_hash;
        doc.batch_id = batch_id.clone();
        doc.doc_type = doc_type.clone();
        doc.created_at = Clock::get()?.unix_timestamp;
        doc.bump = ctx.bumps.document;
        emit!(DocumentHashRecorded {
            document_hash,
            batch_id,
            doc_type,
            owner: doc.owner,
            timestamp: doc.created_at,
        });
        Ok(())
    }
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(init, payer = authority, space = CONFIG_SPACE, seeds = [b"config"], bump)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ManageVerifier<'info> {
    #[account(mut, seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    pub authority: Signer<'info>,
}

#[derive(Accounts)]
#[instruction(batch_id: String)]
pub struct RegisterBatch<'info> {
    #[account(init, payer = authority, space = BATCH_SPACE, seeds = [b"batch", batch_id.as_bytes()], bump)]
    pub batch: Account<'info, BatchRecord>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct VerifyBatch<'info> {
    #[account(mut)]
    pub batch: Account<'info, BatchRecord>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    pub verifier: Signer<'info>,
}

#[derive(Accounts)]
pub struct UpdateBatchStatus<'info> {
    #[account(mut)]
    pub batch: Account<'info, BatchRecord>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    pub actor: Signer<'info>,
}

#[derive(Accounts)]
pub struct ListBatch<'info> {
    #[account(mut)]
    pub batch: Account<'info, BatchRecord>,
    pub authority: Signer<'info>,
}

#[derive(Accounts)]
#[instruction(order_id: String)]
pub struct CreateOrderReference<'info> {
    #[account(init, payer = importer, space = ORDER_SPACE, seeds = [b"order", order_id.as_bytes()], bump)]
    pub order: Account<'info, OrderRecord>,
    pub batch: Account<'info, BatchRecord>,
    #[account(mut)]
    pub importer: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(shipment_id: String)]
pub struct CreateShipmentReference<'info> {
    #[account(init, payer = authority, space = SHIPMENT_SPACE, seeds = [b"shipment", shipment_id.as_bytes()], bump)]
    pub shipment: Account<'info, ShipmentRecord>,
    pub order: Account<'info, OrderRecord>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct RecordShipmentStatus<'info> {
    #[account(mut)]
    pub shipment: Account<'info, ShipmentRecord>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    pub actor: Signer<'info>,
}

#[derive(Accounts)]
pub struct ConfirmDelivery<'info> {
    #[account(mut)]
    pub shipment: Account<'info, ShipmentRecord>,
    pub order: Account<'info, OrderRecord>,
    pub importer: Signer<'info>,
}

#[derive(Accounts)]
#[instruction(document_hash: [u8; 32])]
pub struct RecordDocumentHash<'info> {
    #[account(init, payer = owner, space = DOCUMENT_SPACE, seeds = [b"document", document_hash.as_ref()], bump)]
    pub document: Account<'info, DocumentRecord>,
    #[account(mut)]
    pub owner: Signer<'info>,
    pub system_program: Program<'info, System>,
}
