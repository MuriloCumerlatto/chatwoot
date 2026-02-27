class Api::V1::Widget::ConversationsController < Api::V1::Widget::BaseController
  include Events::Types
  before_action :render_not_found_if_empty, only: [:toggle_typing, :toggle_status, :set_custom_attributes, :destroy_custom_attributes]
  before_action :set_conversation_by_id, only: [:messages, :create_message]

  def index
    convs = conversations.where(status: 0).order(created_at: :desc)

    render json: {
      payload: convs
    }
  end

  def messages
    return head :not_found if @conversation.nil?

    scope = @conversation.messages.order(created_at: :asc)

    if params[:before].present?
      scope = scope.where('messages.id < ?', params[:before].to_i)
    end

    if params[:after].present?
      scope = scope.where('messages.id > ?', params[:after].to_i)
    end

    render json: {
      payload: scope,
      meta: {
        contact_last_seen_at: @conversation.contact_last_seen_at&.to_i
      }
    }
  end

  def create
    ActiveRecord::Base.transaction do
      process_update_contact
      @conversation = create_conversation
      @conversation.messages.create!(message_params)

      @conversation.reload
    end
  end

  def create_message
    return head :not_found if @conversation.nil?

    @message = @conversation.messages.new(message_params_for(@conversation))
    build_attachment_for(@message)
    @message.save!

    render json: @message
  end

  def process_update_contact
    @contact = ContactIdentifyAction.new(
      contact: @contact,
      params: { email: contact_email, phone_number: contact_phone_number, name: contact_name },
      retain_original_contact_name: true,
      discard_invalid_attrs: true
    ).perform
  end

  def update_last_seen
    head :ok && return if conversation.nil?

    conversation.contact_last_seen_at = DateTime.now.utc
    conversation.save!
    ::Conversations::UpdateMessageStatusJob.perform_later(conversation.id, conversation.contact_last_seen_at)
    head :ok
  end

  def transcript
    if conversation.present? && conversation.contact.present? && conversation.contact.email.present?
      ConversationReplyMailer.with(account: conversation.account).conversation_transcript(
        conversation,
        conversation.contact.email
      )&.deliver_later
    end
    head :ok
  end

  def toggle_typing
    case permitted_params[:typing_status]
    when 'on'
      trigger_typing_event(CONVERSATION_TYPING_ON)
    when 'off'
      trigger_typing_event(CONVERSATION_TYPING_OFF)
    end

    head :ok
  end

  def toggle_status
    return head :forbidden unless @web_widget.end_conversation?

    unless conversation.resolved?
      conversation.status = :resolved
      conversation.save!
    end
    head :ok
  end

  def set_custom_attributes
    conversation.update!(custom_attributes: permitted_params[:custom_attributes])
  end

  def destroy_custom_attributes
    conversation.custom_attributes = conversation.custom_attributes.excluding(params[:custom_attribute])
    conversation.save!
    render json: conversation
  end

  private

  def set_conversation_by_id
    @conversation = conversations.find_by(id: params[:id])
  end

  def message_params_for(conv)
    {
      account_id: conv.account_id,
      sender: @contact,
      content: permitted_params.dig(:message, :content),
      inbox_id: conv.inbox_id,
      content_attributes: {
        in_reply_to: permitted_params.dig(:message, :reply_to)
      },
      echo_id: permitted_params.dig(:message, :echo_id),
      message_type: :incoming
    }
  end

  def build_attachment_for(message)
    return if params.dig(:message, :attachments).blank?

    params[:message][:attachments].each do |uploaded_attachment|
      attachment = message.attachments.new(
        account_id: message.account_id,
        file: uploaded_attachment
      )

      if uploaded_attachment.is_a?(ActionDispatch::Http::UploadedFile)
        attachment.file_type = helpers.file_type(uploaded_attachment&.content_type)
      end
    end
  end

  def trigger_typing_event(event)
    Rails.configuration.dispatcher.dispatch(event, Time.zone.now, conversation: conversation, user: @contact)
  end

  def render_not_found_if_empty
    return head :not_found if conversation.nil?
  end

  def permitted_params
    params.permit(
      :id, :typing_status, :website_token, :email,
      contact: [:name, :email, :phone_number],
      message: [:content, :referer_url, :timestamp, :echo_id, :reply_to, attachments: []],
      custom_attributes: {}
    )
  end
end
