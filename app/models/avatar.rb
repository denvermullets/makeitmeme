# A Player's look: a face, a hat and a color, picked when they create or join a Room. Players and game-players
# each keep their own copy (a game-player's survives the Player, ADR 0002). Rows saved before avatars existed, or
# with a part missing, fall back to a look derived from the nickname, so the same name always looks the same.
Avatar = Data.define(:face, :hat, :color)

class Avatar
  FACES = %w[grin smug shock sleepy wink deadpan].freeze
  HATS = %w[none cap crown party beanie headphones].freeze
  # Body color => the hat color it is paired with.
  COLORS = {
    'cyan' => ['#4FD1E8', '#FF2E7E'],
    'pink' => ['#FF5C93', '#FFE14D'],
    'yellow' => ['#FFD23F', '#FF2E7E'],
    'green' => ['#7BE07A', '#B69CFF'],
    'orange' => ['#FF8A3D', '#FFE14D'],
    'lilac' => ['#B69CFF', '#7BE07A'],
    'white' => ['#F5F3F7', '#FF2E7E']
  }.freeze

  # The look for these parts, each part checked; an unknown or blank part comes from `seed`.
  def self.build(face: nil, hat: nil, color: nil, seed: '')
    fallback = derived(seed)
    new(face: FACES.include?(face) ? face : fallback.face,
        hat: HATS.include?(hat) ? hat : fallback.hat,
        color: COLORS.key?(color) ? color : fallback.color)
  end

  # A stable look for a string (a nickname).
  def self.derived(seed)
    n = Zlib.crc32(seed.to_s.downcase)
    new(face: FACES[n % FACES.size], hat: HATS[(n / 7) % HATS.size], color: COLORS.keys[(n / 49) % COLORS.size])
  end

  def self.random
    new(face: FACES.sample, hat: HATS.sample, color: COLORS.keys.sample)
  end

  # Column values for a record that has avatar_face / avatar_hat / avatar_color.
  def attributes = { avatar_face: face, avatar_hat: hat, avatar_color: color }

  def fill = COLORS.fetch(color).first
  def hat_fill = COLORS.fetch(color).last
end
