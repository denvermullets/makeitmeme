class AddAvatars < ActiveRecord::Migration[8.1]
  def change
    %i[players game_players].each do |table|
      add_column table, :avatar_face, :string
      add_column table, :avatar_hat, :string
      add_column table, :avatar_color, :string
    end
  end
end
