# For a record with avatar_face / avatar_hat / avatar_color columns and a nickname.
module HasAvatar
  extend ActiveSupport::Concern

  included do
    validates :avatar_face, inclusion: { in: Avatar::FACES }, allow_nil: true
    validates :avatar_hat, inclusion: { in: Avatar::HATS }, allow_nil: true
    validates :avatar_color, inclusion: { in: Avatar::COLORS.keys }, allow_nil: true
  end

  def avatar
    Avatar.build(face: avatar_face, hat: avatar_hat, color: avatar_color, seed: nickname)
  end
end
