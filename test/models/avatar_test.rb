require 'test_helper'

# A Player's look: picked on the create/join form, copied to their game-player seat, derived from the nickname when
# missing.
class AvatarTest < ActiveSupport::TestCase
  test 'build keeps known parts and fills unknown ones from the seed' do
    avatar = Avatar.build(face: 'wink', hat: 'top hat', color: 'cyan', seed: 'Ada')

    assert_equal 'wink', avatar.face
    assert_equal Avatar.derived('Ada').hat, avatar.hat
    assert_equal 'cyan', avatar.color
    assert_equal ['#4FD1E8', '#FF2E7E'], [avatar.fill, avatar.hat_fill]
  end

  test 'a record without a look gets the same one for the same nickname, any letter case' do
    room = Room.create_with_host(nickname: 'Ada', browser_token: 'ada')
    bob = room.players.create!(nickname: 'Bob', browser_token: 'bob', joined_at: Time.current)

    assert_nil bob.avatar_face
    assert_equal Avatar.derived('bob'), bob.avatar
  end

  test 'creating and joining store the picked look, and taking over an Away Player replaces theirs' do
    look = Avatar.new(face: 'shock', hat: 'crown', color: 'lilac')
    room = Room.create_with_host(nickname: 'Ada', browser_token: 'ada', avatar: look)
    bob = Room.join(code: room.code, nickname: 'Bob', browser_token: 'bob', avatar: look.with(hat: 'party'))

    assert_equal look, room.host.avatar
    assert_equal 'party', bob.avatar.hat

    bob.update!(away_at: Time.current)
    Room.join(code: room.code, nickname: 'Bob', browser_token: 'bob-2', avatar: look.with(face: 'grin'))
    assert_equal 'grin', bob.reload.avatar.face
  end

  test 'an unknown part is refused by validation' do
    room = Room.create_with_host(nickname: 'Ada', browser_token: 'ada')

    assert_not room.host.update(avatar_hat: 'sombrero')
  end
end
